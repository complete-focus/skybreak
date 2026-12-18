export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      const region = (url.searchParams.get('region') || 'EU').toUpperCase();
      const room = (url.searchParams.get('room') || 'PUBLIC').toUpperCase();
      const id = env.GAME_ROOMS.idFromName(`${region}-${room}`);
      const stub = env.GAME_ROOMS.get(id);
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};

export class GameRoom {
  constructor(state) {
    this.state = state;
    this.players = new Map();
    this.scores = { blue: 0, red: 0 };
    this.roundEndsAt = Date.now() + 300_000; // 5-minute round
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }
    if (this.players.size >= 12) {
      return new Response('Room is full (12/12 max)', { status: 403 });
    }

    // Reset round if 5 mins elapsed
    if (Date.now() > this.roundEndsAt) this.resetRound();

    const url = new URL(request.url);
    const id = crypto.randomUUID().slice(0, 8);
    const name = (url.searchParams.get('name') || 'Pilot').slice(0, 16);
    const team = url.searchParams.get('team') === 'red' ? 'red' : 'blue';
    const aircraft = url.searchParams.get('aircraft') || 'f_valkyrie';

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const queueIndex = this.players.size;
    const player = {
      id, name, team, aircraft, kills: 0, ws: server,
      p: [0, 26, 260 + queueIndex * 32],
      q: [0, 0, 0, 1],
      hp: 100
    };
    this.players.set(id, player);

    server.send(JSON.stringify({
      type: 'welcome',
      id,
      queueIndex,
      roundEndsAt: this.roundEndsAt,
      scores: this.scores,
      players: this.serializePlayers()
    }));

    this.broadcast({ type: 'join', player: this.publicPlayer(player) }, id);

    server.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (Date.now() > this.roundEndsAt) {
          this.resetRound();
          return;
        }
        if (msg.type === 'state' && Array.isArray(msg.p) && Array.isArray(msg.q)) {
          player.p = msg.p.map(n => Math.max(-5500, Math.min(5500, Number(n) || 0)));
          player.q = msg.q.map(n => Number(n) || 0);
          player.hp = Math.max(0, Math.min(250, Number(msg.hp) || 0));
          this.broadcast({ type: 'state', id, p: player.p, q: player.q, hp: player.hp }, id);
        } else if (msg.type === 'kill') {
          player.kills = (player.kills || 0) + 1;
          this.scores[player.team] = (this.scores[player.team] || 0) + 1;
          this.broadcast({ type: 'kill', killer: player.name, victim: msg.victim, scores: this.scores, players: this.serializePlayers() });
        }
      } catch {}
    });

    server.addEventListener('close', () => {
      this.players.delete(id);
      this.broadcast({ type: 'leave', id });
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  resetRound() {
    this.scores = { blue: 0, red: 0 };
    this.roundEndsAt = Date.now() + 300_000;
    let idx = 0;
    for (const p of this.players.values()) {
      p.kills = 0;
      p.p = [0, 26, 260 + idx * 32];
      idx++;
    }
    this.broadcast({
      type: 'round_reset',
      roundEndsAt: this.roundEndsAt,
      scores: this.scores,
      players: this.serializePlayers()
    });
  }

  publicPlayer(p) {
    return { id: p.id, name: p.name, team: p.team, aircraft: p.aircraft, kills: p.kills || 0, p: p.p, q: p.q, hp: p.hp };
  }

  serializePlayers() {
    return Array.from(this.players.values()).map(p => this.publicPlayer(p));
  }

  broadcast(data, excludeId = null) {
    const raw = JSON.stringify(data);
    for (const [id, p] of this.players.entries()) {
      if (id === excludeId) continue;
      try { p.ws.send(raw); } catch {}
    }
  }
}
