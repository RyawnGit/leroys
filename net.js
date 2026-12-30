// Online play: rollback session (keeps two sims in step) and the WebRTC link.
'use strict';
const NET_VERSION = 1; // raise whenever sim.js or the messages change

// Only button presses are sent. We guess the other player's buttons, and when a
// guess turns out wrong we rewind to that tick and replay with the real ones.
class Session {
  constructor(local, seed, send) {
    this.local = local; this.send = send;
    this.delay = 2; this.maxAhead = 14;
    this.state = Sim.create(seed);
    this.frame = 0;
    this.inputs = [[], []]; // real inputs by frame
    this.used = [];         // what we assumed the other player pressed
    for (let f = 0; f < this.delay; f++) this.inputs[0][f] = this.inputs[1][f] = 0;
    this.confirmed = this.delay - 1; // last frame with the other player's real input
    this.acked = this.delay - 1;     // last frame of ours they have
    this.wrong = Infinity;
    this.snaps = Array.from({ length: 64 }, () => ({}));
    this.remoteFrame = 0; this.remoteLead = 0; this.lead = 0; this.lastSkip = 0;
    this.nextHash = 120; this.hashes = new Map(); this.theirs = new Map(); this.desynced = false;
    this.rollbacks = 0; this.stalled = 0;
  }
  receive(m) {
    const mine = this.inputs[1 - this.local];
    if (!Array.isArray(m.a) || !Number.isInteger(m.f)) return;
    for (let i = 0; i < m.a.length; i++) {
      const f = m.f + i;
      if (f !== this.confirmed + 1) continue;
      mine[f] = m.a[i] & 1023; this.confirmed = f;
      if (f < this.frame && this.used[f] !== mine[f]) this.wrong = Math.min(this.wrong, f);
    }
    if (m.k > this.acked) this.acked = m.k;
    if (m.n >= this.remoteFrame) { this.remoteFrame = m.n; this.remoteLead = m.l; this.lead = this.frame - m.n; }
    if (m.h) { this.theirs.set(m.h[0], m.h[1]); this.compare(m.h[0]); }
  }
  compare(f) {
    if (!this.hashes.has(f) || !this.theirs.has(f)) return;
    if (this.hashes.get(f) !== this.theirs.get(f)) this.desynced = true;
    this.hashes.delete(f); this.theirs.delete(f);
  }
  transmit(h) {
    const mine = this.inputs[this.local], from = this.acked + 1;
    this.send({ t: 'i', f: from, a: mine.slice(from), k: this.confirmed, n: this.frame, l: this.lead, h });
  }
  run(ev) {
    const f = this.frame, them = 1 - this.local;
    Sim.copyInto(this.snaps[f % 64], this.state);
    const other = f <= this.confirmed ? this.inputs[them][f] : this.inputs[them][this.confirmed];
    this.used[f] = other;
    const own = this.inputs[this.local][f];
    this.local === 0 ? Sim.step(this.state, own, other, ev) : Sim.step(this.state, other, own, ev);
    this.frame++;
  }
  // One tick. Returns false if it had to wait for the other player.
  advance(input, ev) {
    if (this.wrong < this.frame) {
      const now = this.frame;
      this.frame = this.wrong; this.rollbacks++;
      Sim.copyInto(this.state, this.snaps[this.wrong % 64]);
      while (this.frame < now) this.run(ev);
    }
    this.wrong = Infinity;
    let h;
    if (this.nextHash < this.frame && this.nextHash <= this.confirmed + 1) {
      h = [this.nextHash, Sim.hash(this.snaps[this.nextHash % 64])];
      this.hashes.set(h[0], h[1]); this.compare(h[0]); this.nextHash += 120;
    }
    // If we run ahead of the other player, skip a tick now and then so they catch up.
    const ahead = (this.lead - this.remoteLead) / 2;
    const ease = ahead > 1 && this.frame - this.lastSkip > 10;
    if (ease) this.lastSkip = this.frame;
    const wait = this.frame - this.confirmed > this.maxAhead;
    if (wait || ease) { this.stalled = wait ? this.stalled + 1 : 0; this.transmit(h); return false; }
    this.stalled = 0;
    this.inputs[this.local][this.frame + this.delay] = input;
    this.run(ev);
    this.transmit(h);
    return true;
  }
}

// WebRTC through the free PeerJS service, which only introduces the two browsers.
const Link = {
  peer: null, conn: null, closing: false,
  load() {
    if (window.Peer) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
      s.integrity = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
      s.crossOrigin = 'anonymous';
      s.onload = ok; s.onerror = () => no(new Error('Could not load the connection library. Check your internet.'));
      document.head.append(s);
    });
  },
  code() {
    const set = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(6)), b => set[b % set.length]).join('');
  },
  // cb: ready(code), open(), message(m), fail(text)
  async host(cb) {
    this.close(); this.closing = false;
    await this.load();
    const code = this.code(), peer = this.peer = new Peer('leroys-' + code);
    peer.on('open', () => cb.ready(code));
    peer.on('connection', c => { if (this.conn) { c.on('open', () => c.close()); return; } this.wire(c, cb); });
    this.watch(peer, cb);
  },
  async join(code, cb) {
    this.close(); this.closing = false;
    await this.load();
    const peer = this.peer = new Peer();
    peer.on('open', () => this.wire(peer.connect('leroys-' + code, { reliable: false, serialization: 'json' }), cb));
    this.watch(peer, cb);
    setTimeout(() => { if (this.peer === peer && !(this.conn && this.conn.open)) cb.fail('Could not connect. Check the code, or try a different network.'); }, 20000);
  },
  watch(peer, cb) {
    peer.on('error', e => {
      if (this.peer !== peer || (this.conn && this.conn.open)) return; // the game no longer needs the service
      cb.fail(e.type === 'peer-unavailable' ? 'No game found with that code.' : 'Connection problem: ' + e.type);
    });
  },
  wire(c, cb) {
    this.conn = c;
    c.on('open', () => cb.open());
    c.on('data', m => { if (m && typeof m === 'object' && this.conn === c) cb.message(m); });
    c.on('close', () => { if (this.conn === c && !this.closing) cb.fail('The other player left.'); });
  },
  send(m) { if (this.conn && this.conn.open) this.conn.send(m); },
  close() {
    this.closing = true;
    if (this.peer) this.peer.destroy();
    this.peer = this.conn = null;
  },
};
