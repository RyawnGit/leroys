// Online play: rollback session (keeps every player's sim in step) and the WebRTC links.
'use strict';
const NET_VERSION = 15; // raise whenever sim.js or the messages change
const PRESSES = ~Sim.LEFT; // everything a player can send: buttons, where a stick points, and new weapons while dead

// Only button presses are sent. We guess the other players' buttons, and when a
// guess turns out wrong we rewind to that tick and replay with the real ones.
// Guests talk only to the host (player 0), who passes everyone's buttons on.
class Session {
  constructor(local, count, start, send) { // start: a seed, or a game to carry on; send(player, message)
    this.local = local; this.count = count; this.send = send;
    this.delay = 2; this.maxAhead = 30; // half a second of guessing before the game has to wait
    this.state = typeof start === 'number' ? Sim.create(start, count) : start;
    this.frame = 0;
    this.all = Array.from({ length: count }, (_, i) => i);
    this.players = this.all.filter(p => !this.state.w[p].bot); // bots play themselves inside the game, so nothing is sent for them
    this.inputs = this.all.map(() => Array(this.delay).fill(0)); // real inputs by frame
    this.confirmed = this.all.map(() => this.delay - 1);         // last frame we have for each player
    this.used = [];                                                  // what we assumed, by frame
    this.wrong = Infinity;
    this.snaps = Array.from({ length: 64 }, () => ({}));
    this.links = new Map();
    for (const p of this.players) if (p !== local && (local === 0 || p === 0))
      this.links.set(p, { acked: this.all.map(() => this.delay - 1), frame: 0, remoteLead: 0, lead: 0, theirs: new Map() });
    this.left = new Set();
    this.lastSkip = 0; this.nextHash = 120; this.hashes = new Map(); this.desynced = false;
    this.rollbacks = 0; this.stalled = 0;
  }
  put(p, f, v) {
    this.inputs[p][f] = v; this.confirmed[p] = f;
    if (f < this.frame && this.used[f][p] !== v) this.wrong = Math.min(this.wrong, f);
  }
  receive(from, m) {
    const link = this.links.get(from);
    if (!link || !m.i || !Array.isArray(m.k)) return;
    for (const p of this.players) {
      if (p === this.local || (this.local === 0 && p !== from) || !Array.isArray(m.i[p])) continue;
      const [first, list] = m.i[p];
      if (!Number.isInteger(first) || !Array.isArray(list)) continue;
      const mask = this.local === 0 ? PRESSES : PRESSES | Sim.LEFT; // only the host may say someone left
      list.forEach((v, n) => { if (first + n === this.confirmed[p] + 1) this.put(p, first + n, v & mask); });
    }
    for (const p of this.players) if (m.k[p] > link.acked[p] && m.k[p] <= this.confirmed[p]) link.acked[p] = m.k[p];
    if (m.n >= link.frame) { link.frame = m.n; link.remoteLead = m.l; link.lead = this.frame - m.n; }
    if (m.h) { link.theirs.set(m.h[0], m.h[1]); this.compare(); }
  }
  compare() {
    for (const link of this.links.values()) for (const [f, h] of link.theirs) {
      if (!this.hashes.has(f)) continue;
      if (this.hashes.get(f) !== h) this.desynced = true;
      link.theirs.delete(f);
    }
    for (const f of this.hashes.keys()) if (f < this.nextHash - 1200) this.hashes.delete(f);
  }
  drop(p) { if (this.links.delete(p)) this.left.add(p); } // host only
  transmit(h) {
    for (const [to, link] of this.links) {
      const i = {};
      for (const p of this.players) {
        if (p === to || (this.local !== 0 && p !== this.local)) continue;
        const from = link.acked[p] + 1;
        if (this.confirmed[p] >= from) i[p] = [from, this.inputs[p].slice(from, this.confirmed[p] + 1)];
      }
      this.send(to, { t: 'i', i, k: this.confirmed, n: this.frame, l: link.lead, h });
    }
  }
  run(ev) {
    const f = this.frame;
    Sim.copyInto(this.snaps[f % 64], this.state);
    this.used[f] = this.all.map(p => this.inputs[p][Math.min(f, this.confirmed[p])]);
    Sim.step(this.state, this.used[f], ev);
    this.frame++;
  }
  rewind(ev) {
    if (this.wrong < this.frame) {
      const now = this.frame;
      this.frame = this.wrong; this.rollbacks++;
      Sim.copyInto(this.state, this.snaps[this.wrong % 64]);
      while (this.frame < now) this.run(ev);
    }
    this.wrong = Infinity;
  }
  // The player holding things up. With only bots for company, that is yourself.
  slowest() { return this.players.filter(p => p !== this.local).reduce((a, b) => a === this.local || this.confirmed[b] < this.confirmed[a] ? b : a, this.local); }
  get ping() { let n = 0; for (const l of this.links.values()) n = Math.max(n, l.lead + l.remoteLead); return Math.max(0, Math.round(n * 1000 / 60)); } // there and back, in ms: the slowest link
  // One tick. Returns false if it had to wait for someone.
  advance(input, ev) {
    for (const p of this.left) while (this.confirmed[p] < this.frame + this.delay) this.put(p, this.confirmed[p] + 1, Sim.LEFT);
    this.rewind(ev);
    const known = this.confirmed[this.slowest()];
    let h;
    if (this.nextHash < this.frame && this.nextHash <= known + 1) {
      h = [this.nextHash, Sim.hash(this.snaps[this.nextHash % 64])];
      this.hashes.set(h[0], h[1]); this.nextHash += 120; this.compare();
    }
    // If we run ahead of someone, skip a tick now and then so they catch up.
    let ahead = 0;
    for (const link of this.links.values()) ahead = Math.max(ahead, (link.lead - link.remoteLead) / 2);
    const ease = ahead > 1 && this.frame - this.lastSkip > 10;
    if (ease) this.lastSkip = this.frame;
    const wait = this.frame - known > this.maxAhead;
    if (wait || ease) { this.stalled = wait ? this.stalled + 1 : 0; this.transmit(h); return false; }
    this.stalled = 0;
    this.put(this.local, this.frame + this.delay, input & PRESSES);
    this.run(ev);
    this.transmit(h);
    return true;
  }
}

// WebRTC through the free PeerJS service, which only introduces the two browsers.
const Link = {
  peer: null, conns: new Set(), closing: false,
  load() {
    if (window.Peer) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
      s.integrity = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
      s.crossOrigin = 'anonymous';
      s.onload = () => { this.hurry(); ok(); }; s.onerror = () => no(new Error('Could not load the connection library. Check your internet.'));
      document.head.append(s);
    });
  },
  // The library has lost messages sent again, and what follows slows down behind them. Ours repeat whatever has not arrived, so skip that.
  hurry() {
    const P = window.RTCPeerConnection && RTCPeerConnection.prototype; if (!P || P.hurried) return;
    const make = P.createDataChannel; P.hurried = true;
    P.createDataChannel = function (label, o) { return make.call(this, label, o && o.ordered === false ? { ...o, maxRetransmits: 0 } : o); };
  },
  code() {
    const set = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(6)), b => set[b % set.length]).join('');
  },
  // cb: ready(code), open(conn), message(conn, m), gone(conn), fail(text)
  async host(cb) {
    this.close(); this.closing = false;
    await this.load();
    const code = this.code(), peer = this.peer = new Peer('leroys-' + code);
    peer.on('open', () => cb.ready(code));
    peer.on('connection', c => this.wire(c, cb));
    this.watch(peer, cb);
  },
  async join(code, cb) {
    this.close(); this.closing = false;
    await this.load();
    const peer = this.peer = new Peer();
    peer.on('open', () => this.wire(peer.connect('leroys-' + code, { reliable: false, serialization: 'json' }), cb));
    this.watch(peer, cb);
    setTimeout(() => { if (this.peer === peer && !this.live()) cb.fail('Could not connect. Check the code, or try a different network.'); }, 20000);
  },
  watch(peer, cb) {
    peer.on('error', e => {
      if (this.peer !== peer || this.live()) return; // the game no longer needs the service
      cb.fail(e.type === 'peer-unavailable' ? 'No game found with that code.' : 'Connection problem: ' + e.type);
    });
  },
  live() { return [...this.conns].some(c => c.open); },
  wire(c, cb) {
    this.conns.add(c);
    c.on('open', () => { if (this.conns.has(c)) cb.open(c); });
    c.on('data', m => { if (m && typeof m === 'object' && this.conns.has(c)) cb.message(c, m); });
    c.on('close', () => { if (this.conns.delete(c) && !this.closing) cb.gone(c); });
  },
  send(c, m) {
    if (!c.open) return;
    if (m.t === 'i' && c.dataChannel && c.dataChannel.bufferedAmount > 20000) return; // the line is full: a later one will carry the same presses
    c.send(m);
  },
  kick(c) { this.conns.delete(c); setTimeout(() => c.close(), 500); }, // let a last message get out
  close() {
    this.closing = true; this.conns.clear();
    if (this.peer) this.peer.destroy();
    this.peer = null;
  },
};
