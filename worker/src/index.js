const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const VALID_PARTY_MODES = ['dogfight', 'air_superiority', 'survival', 'escort', 'patrol', 'free_flight'];
const VALID_DIFFS = ['easy', 'medium', 'hard'];

function withCors(body, init = {}) {
  const headers = new Headers(init.headers || {});
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(body, { ...init, headers });
}

function getRoomNamespace(env) {
  if (env.GAME_ROOM) return env.GAME_ROOM;
  if (env.ROOMS) return env.ROOMS;
  if (env.MATCH_ROOM) return env.MATCH_ROOM;
  if (env.GAME_ROOMS) return env.GAME_ROOMS;
  return Object.values(env).find(
    (v) => v && typeof v.idFromName === 'function' && typeof v.get === 'function'
  );
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return withCors(null, { status: 204 });
    }

    const ns = getRoomNamespace(env);
    if (!ns) {
      return withCors(JSON.stringify({ error: 'No Durable Object binding found in env.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const url = new URL(request.url);

    // Health check
    if (url.pathname === '/health' || (url.pathname === '/' && request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')) {
      return withCors(JSON.stringify({ ok: true, service: 'skybreak-mp' }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Matchmaking endpoint (/find or /matchmake)
    if (url.pathname === '/find' || url.pathname === '/matchmake') {
      const mmId = ns.idFromName('__MATCHMAKER__');
      const mmStub = ns.get(mmId);
      const res = await mmStub.fetch(`https://internal/find${url.search}`);
      const text = await res.text();
      return withCors(text, {
        status: res.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // WebSocket room connection
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const kind = (url.searchParams.get('kind') || 'online').toLowerCase() === 'party' ? 'party' : 'online';
      const region = (url.searchParams.get('region') || 'NA').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 8) || 'NA';
      const mode = (url.searchParams.get('mode') || 'public').toLowerCase() === 'dogfight' ? 'dogfight' : 'public';
      const defaultRoom = kind === 'party' ? 'PRT-100' : mode === 'dogfight' ? 'DF-1' : 'PUB-1';
      const room = (url.searchParams.get('room') || defaultRoom).toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || defaultRoom;

      const doKey = kind === 'party' ? `PARTY:${room}` : `ONLINE:${region}:${mode}:${room}`;
      const id = ns.idFromName(doKey);
      const stub = ns.get(id);

      const forwardUrl = new URL(request.url);
      forwardUrl.searchParams.set('kind', kind);
      forwardUrl.searchParams.set('region', region);
      forwardUrl.searchParams.set('mode', mode);
      forwardUrl.searchParams.set('room', room);

      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    return withCors('Not found', { status: 404 });
  }
};

export class GameRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;

    // Matchmaker registry (used only on __MATCHMAKER__)
    this.registry = new Map();

    // Active room state
    this.clients = new Map();
    this.kind = null; // 'party' | 'online'
    this.roomCode = '';
    this.region = 'NA';
    this.mode = 'public'; // 'public' | 'dogfight'
    this.hostId = null;
    this.partyConfig = { mode: 'dogfight', map: 'mountain', aiEnabled: false, aiDiff: 'medium' };
    this.scores = { blue: 0, red: 0 };
    this.phase = 'lobby'; // 'lobby' | 'waiting' | 'playing' | 'results'
    this.roundEndsAt = 0;
    this.resultsEndsAt = 0;
    this.roundTimer = null;
    this.resultsTimer = null;
  }

  async fetch(request) {
    const url = new URL(request.url);

    // Internal matchmaker endpoints
    if (url.hostname === 'internal') {
      if (url.pathname === '/register' && request.method === 'POST') {
        const data = await request.json();
        const key = `${data.region}:${data.mode}:${data.roomCode}`;
        if (!data.count || data.count <= 0) {
          this.registry.delete(key);
        } else {
          this.registry.set(key, { ...data, updatedAt: Date.now() });
        }
        return new Response('ok');
      }

      if (url.pathname === '/find') {
        const region = (url.searchParams.get('region') || 'NA').toUpperCase();
        const mode = (url.searchParams.get('mode') || 'public').toLowerCase() === 'dogfight' ? 'dogfight' : 'public';
        const size = Math.max(1, parseInt(url.searchParams.get('size') || '1', 10) || 1);
        const maxPlayers = mode === 'dogfight' ? 2 : 12;
        const prefix = mode === 'dogfight' ? 'DF' : 'PUB';

        const now = Date.now();
        for (const [k, v] of this.registry.entries()) {
          if (now - v.updatedAt > 3600_000 || v.count <= 0) this.registry.delete(k);
        }

        const candidates = [];
        for (const info of this.registry.values()) {
          if (info.region === region && info.mode === mode && info.count + size <= maxPlayers) {
            candidates.push(info);
          }
        }
        candidates.sort((a, b) => b.count - a.count);

        if (candidates.length > 0) {
          const picked = candidates[0];
          const team = picked.blue <= picked.red ? 'blue' : 'red';
          return new Response(JSON.stringify({ region, roomCode: picked.roomCode, team }), {
            headers: { 'Content-Type': 'application/json' }
          });
        }

        let num = 1;
        while (this.registry.has(`${region}:${mode}:${prefix}-${num}`)) num++;
        return new Response(JSON.stringify({ region, roomCode: `${prefix}-${num}`, team: 'blue' }), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      return this.handleWebSocket(request, url);
    }

    return new Response('Not found', { status: 404 });
  }

  clearTimers() {
    if (this.roundTimer) { clearTimeout(this.roundTimer); this.roundTimer = null; }
    if (this.resultsTimer) { clearTimeout(this.resultsTimer); this.resultsTimer = null; }
  }

  handleWebSocket(_request, url) {
    const kind = url.searchParams.get('kind') === 'party' ? 'party' : 'online';
    const region = (url.searchParams.get('region') || 'NA').toUpperCase();
    const mode = url.searchParams.get('mode') === 'dogfight' ? 'dogfight' : 'public';
    const room = (url.searchParams.get('room') || 'PRT-100').toUpperCase();
    const name = (url.searchParams.get('name') || 'Pilot').trim().slice(0, 16) || 'Pilot';
    const requestedTeam = (url.searchParams.get('team') || '').toLowerCase();
    const aircraft = (url.searchParams.get('aircraft') || '').trim().slice(0, 32);

    const maxPlayers = kind === 'online' && mode === 'dogfight' ? 2 : 12;
    if (this.clients.size >= maxPlayers) {
      return new Response('Room full', { status: 409 });
    }

    if (!this.kind) {
      this.kind = kind;
      this.region = region;
      this.mode = mode;
      this.roomCode = room;
      this.phase = kind === 'party' ? 'lobby' : (mode === 'dogfight' ? 'waiting' : 'playing');
    }

    const id = crypto.randomUUID().slice(0, 8);
    const blueCount = [...this.clients.values()].filter(c => c.team === 'blue').length;
    const redCount = [...this.clients.values()].filter(c => c.team === 'red').length;

    let team;
    if (kind === 'online' && mode === 'dogfight') {
      const existing = [...this.clients.values()][0];
      team = existing ? (existing.team === 'blue' ? 'red' : 'blue') : 'blue';
    } else if (requestedTeam === 'blue' || requestedTeam === 'red') {
      team = requestedTeam;
    } else {
      team = blueCount <= redCount ? 'blue' : 'red';
    }

    if (kind === 'party' && !this.hostId) this.hostId = id;

    const pair = new WebSocketPair();
    const clientWs = pair[0];
    const serverWs = pair[1];
    serverWs.accept();

    const client = {
      ws: serverWs,
      id,
      name,
      team,
      aircraft,
      kills: 0,
      deaths: 0,
      alive: true,
      queueIndex: this.clients.size,
      hp: undefined,
      p: undefined,
      q: undefined
    };
    this.clients.set(id, client);

    serverWs.addEventListener('message', (evt) => {
      this.handleMessage(client, evt.data);
    });
    serverWs.addEventListener('close', () => this.handleLeave(client));
    serverWs.addEventListener('error', () => this.handleLeave(client));

    if (kind === 'party') {
      this.send(serverWs, {
        type: 'welcome',
        kind: 'party',
        id,
        roomCode: this.roomCode,
        hostId: this.hostId,
        partyConfig: this.partyConfig,
        players: this.serializePlayers()
      });

      this.broadcast({
        type: 'join',
        player: this.serializePlayer(client),
        hostId: this.hostId
      }, id);

      if (this.phase === 'playing') {
        this.send(serverWs, {
          type: 'party_match_start',
          partyConfig: this.partyConfig,
          players: this.serializePlayers(),
          roundEndsAt: this.roundEndsAt
        });
      }
    } else {
      if (this.mode === 'public' && this.phase !== 'playing' && this.phase !== 'results') {
        this.phase = 'playing';
        this.scores = { blue: 0, red: 0 };
        this.roundEndsAt = Date.now() + 300_000;
        this.scheduleRoundEnd();
      }

      this.send(serverWs, {
        type: 'welcome',
        kind: 'online',
        id,
        region: this.region,
        roomCode: this.roomCode,
        mode: this.mode,
        team: client.team,
        queueIndex: client.queueIndex,
        roundEndsAt: this.roundEndsAt,
        scores: this.scores,
        phase: this.phase,
        players: this.serializePlayers()
      });

      this.broadcast({
        type: 'join',
        player: this.serializePlayer(client),
        hostId: this.hostId
      }, id);

      if (this.mode === 'dogfight' && this.clients.size === 2 && this.phase === 'waiting') {
        this.resetRound();
      }

      this.reportRoom();
    }

    return new Response(null, { status: 101, webSocket: clientWs });
  }

  serializePlayer(c) {
    const out = {
      id: c.id,
      name: c.name,
      team: c.team,
      aircraft: c.aircraft,
      kills: c.kills,
      deaths: c.deaths,
      alive: c.alive,
      queueIndex: c.queueIndex
    };
    if (typeof c.hp === 'number') out.hp = c.hp;
    if (c.p) out.p = c.p;
    if (c.q) out.q = c.q;
    return out;
  }

  serializePlayers() {
    return [...this.clients.values()].map(c => this.serializePlayer(c));
  }

  send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch {}
  }

  broadcast(obj, excludeId = null) {
    const raw = JSON.stringify(obj);
    for (const c of this.clients.values()) {
      if (excludeId && c.id === excludeId) continue;
      try { c.ws.send(raw); } catch {}
    }
  }

  handleMessage(client, raw) {
    let msg;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }

    switch (msg.type) {
      case 'state': {
        if (Array.isArray(msg.p) && msg.p.length === 3) client.p = msg.p;
        if (Array.isArray(msg.q) && msg.q.length === 4) client.q = msg.q;
        if (typeof msg.hp === 'number') client.hp = msg.hp;
        if (typeof msg.alive === 'boolean') client.alive = msg.alive;

        this.broadcast({
          type: 'state',
          id: client.id,
          name: client.name,
          team: client.team,
          aircraft: client.aircraft,
          kills: client.kills,
          deaths: client.deaths,
          p: client.p,
          q: client.q,
          hp: client.hp,
          alive: client.alive
        }, client.id);
        break;
      }

      case 'hit': {
        if (this.phase !== 'playing') return;
        const target = this.clients.get(msg.targetId);
        if (!target || target.team === client.team) return;
        const dmg = Math.max(0, Math.min(200, Number(msg.dmg) || 0));
        this.send(target.ws, {
          type: 'hit',
          dmg,
          attackerId: client.id,
          attackerName: client.name
        });
        break;
      }

      case 'died': {
        if (this.phase !== 'playing') return;
        client.deaths++;
        client.alive = false;

        const killer = msg.killerId ? this.clients.get(msg.killerId) : null;
        if (killer && killer.id !== client.id) {
          killer.kills++;
          this.scores[killer.team] = (this.scores[killer.team] || 0) + 1;
          this.broadcast({
            type: 'kill',
            killer: killer.name,
            victim: client.name,
            scores: this.scores,
            players: this.serializePlayers()
          });
        } else {
          const opp = client.team === 'blue' ? 'red' : 'blue';
          this.scores[opp] = (this.scores[opp] || 0) + 1;
          this.broadcast({
            type: 'kill',
            killer: String(msg.killerName || 'Terrain Crash').slice(0, 24),
            victim: client.name,
            scores: this.scores,
            players: this.serializePlayers()
          });
        }
        this.checkWinCondition();
        break;
      }

      case 'kill': {
        // AI kill reported by a pilot in a party match with bots enabled
        if (this.phase !== 'playing') return;
        client.kills++;
        this.scores[client.team] = (this.scores[client.team] || 0) + 1;
        this.broadcast({
          type: 'kill',
          killer: client.name,
          victim: String(msg.victim || 'Enemy AI').slice(0, 24),
          scores: this.scores,
          players: this.serializePlayers()
        });
        this.checkWinCondition();
        break;
      }

      case 'sync_time': {
        if (this.phase === 'playing' && this.roundEndsAt > 0 && Date.now() >= this.roundEndsAt) {
          this.endRound();
        }
        break;
      }

      // ---- PARTY HOST CONTROLS ----
      case 'party_update': {
        if (this.kind !== 'party') return;
        if (client.id !== this.hostId) {
          this.send(client.ws, { type: 'party_error', error: 'Only the host can change match settings.' });
          return;
        }
        const mode = VALID_PARTY_MODES.includes(msg.mode) ? msg.mode : this.partyConfig.mode;
        const map = typeof msg.map === 'string' && msg.map.trim() ? msg.map.trim().slice(0, 24) : this.partyConfig.map;
        const aiEnabled = Boolean(msg.aiEnabled);
        const aiDiff = VALID_DIFFS.includes(msg.aiDiff) ? msg.aiDiff : this.partyConfig.aiDiff;
        this.partyConfig = { mode, map, aiEnabled, aiDiff };
        this.broadcast({
          type: 'party_state',
          hostId: this.hostId,
          partyConfig: this.partyConfig,
          players: this.serializePlayers()
        });
        break;
      }

      case 'party_set_team': {
        if (this.kind !== 'party') return;
        if (client.id !== this.hostId) {
          this.send(client.ws, { type: 'party_error', error: 'Only the host can switch teams.' });
          return;
        }
        const target = this.clients.get(msg.targetId);
        if (!target) return;
        target.team = msg.team === 'red' ? 'red' : 'blue';
        this.broadcast({
          type: 'party_state',
          hostId: this.hostId,
          partyConfig: this.partyConfig,
          players: this.serializePlayers()
        });
        break;
      }

      case 'party_start': {
        if (this.kind !== 'party') return;
        if (client.id !== this.hostId) {
          this.send(client.ws, { type: 'party_error', error: 'Only the host can start the match.' });
          return;
        }
        this.clearTimers();
        this.scores = { blue: 0, red: 0 };
        this.phase = 'playing';

        let qi = 0;
        for (const c of this.clients.values()) {
          c.kills = 0;
          c.deaths = 0;
          c.alive = true;
          c.hp = undefined;
          c.queueIndex = qi++;
        }

        const m = this.partyConfig.mode;
        if (m === 'dogfight' || m === 'air_superiority') {
          this.roundEndsAt = Date.now() + 300_000;
          this.scheduleRoundEnd();
        } else if (m === 'escort') {
          this.roundEndsAt = Date.now() + 180_000;
          this.scheduleRoundEnd();
        } else {
          this.roundEndsAt = 0;
        }

        this.broadcast({
          type: 'party_match_start',
          partyConfig: this.partyConfig,
          players: this.serializePlayers(),
          roundEndsAt: this.roundEndsAt
        });
        break;
      }

      case 'party_return_lobby': {
        if (this.kind !== 'party') return;
        if (client.id !== this.hostId) {
          this.send(client.ws, { type: 'party_error', error: 'Only the host can return to the lobby.' });
          return;
        }
        this.returnPartyToLobby();
        break;
      }

      case 'party_queue_online': {
        if (this.kind !== 'party') return;
        if (client.id !== this.hostId) {
          this.send(client.ws, { type: 'party_error', error: 'Only the host can queue the squad online.' });
          return;
        }
        this.clearTimers();
        this.broadcast({
          type: 'party_transfer',
          region: String(msg.region || 'NA').toUpperCase(),
          roomCode: String(msg.roomCode || 'PUB-1').toUpperCase(),
          team: msg.team === 'red' ? 'red' : 'blue',
          onlineMode: msg.onlineMode === 'dogfight' ? 'dogfight' : 'public'
        });
        break;
      }
    }
  }

  handleLeave(client) {
    if (!this.clients.has(client.id)) return;
    this.clients.delete(client.id);

    if (this.kind === 'party' && this.hostId === client.id) {
      const next = this.clients.values().next().value;
      this.hostId = next ? next.id : null;
    }

    this.broadcast({
      type: 'leave',
      id: client.id,
      hostId: this.hostId
    });

    if (this.clients.size === 0) {
      this.clearTimers();
      this.phase = this.kind === 'party' ? 'lobby' : (this.mode === 'dogfight' ? 'waiting' : 'playing');
    } else if (this.kind === 'online' && this.mode === 'dogfight' && this.clients.size === 1) {
      this.clearTimers();
      this.phase = 'waiting';
      this.roundEndsAt = 0;
      this.broadcast({ type: 'waiting_opponent' });
    }

    if (this.kind === 'online') this.reportRoom();
  }

  checkWinCondition() {
    const activeMode = this.kind === 'party' ? this.partyConfig.mode : this.mode;
    if (activeMode === 'dogfight' && (this.scores.blue >= 3 || this.scores.red >= 3)) {
      this.endRound();
    } else if (activeMode === 'air_superiority' && (this.scores.blue >= 15 || this.scores.red >= 15)) {
      this.endRound();
    }
  }

  scheduleRoundEnd() {
    if (this.roundTimer) { clearTimeout(this.roundTimer); this.roundTimer = null; }
    if (!this.roundEndsAt) return;
    const ms = Math.max(500, this.roundEndsAt - Date.now());
    this.roundTimer = setTimeout(() => {
      if (this.phase === 'playing') this.endRound();
    }, ms);
  }

  endRound() {
    if (this.phase === 'results') return;
    this.clearTimers();
    this.phase = 'results';
    this.resultsEndsAt = Date.now() + 8000;

    let winner = 'DRAW';
    if (this.kind === 'party' && this.partyConfig.mode === 'escort' && this.scores.blue >= this.scores.red) {
      winner = 'ESCORT SUCCESSFUL';
    } else if (this.scores.blue > this.scores.red) {
      winner = 'BLUE TEAM WINS';
    } else if (this.scores.red > this.scores.blue) {
      winner = 'RED TEAM WINS';
    }

    const leaderboard = this.serializePlayers().sort((a, b) => (b.kills - a.kills) || (a.deaths - b.deaths));

    this.broadcast({
      type: 'round_over',
      winner,
      scores: this.scores,
      leaderboard,
      resultsEndsAt: this.resultsEndsAt
    });

    this.resultsTimer = setTimeout(() => {
      if (this.kind === 'party') this.returnPartyToLobby();
      else this.resetRound();
    }, 8000);
  }

  resetRound() {
    this.clearTimers();
    this.phase = 'playing';
    this.scores = { blue: 0, red: 0 };

    let qi = 0;
    for (const c of this.clients.values()) {
      c.kills = 0;
      c.deaths = 0;
      c.alive = true;
      c.hp = undefined;
      c.queueIndex = qi++;
    }

    this.roundEndsAt = Date.now() + 300_000;
    this.broadcast({
      type: 'round_reset',
      players: this.serializePlayers(),
      roundEndsAt: this.roundEndsAt
    });
    this.scheduleRoundEnd();
  }

  returnPartyToLobby() {
    this.clearTimers();
    this.phase = 'lobby';
    this.scores = { blue: 0, red: 0 };
    this.roundEndsAt = 0;
    this.resultsEndsAt = 0;

    for (const c of this.clients.values()) {
      c.kills = 0;
      c.deaths = 0;
      c.alive = true;
      c.hp = undefined;
    }

    this.broadcast({
      type: 'party_return_lobby',
      hostId: this.hostId,
      partyConfig: this.partyConfig,
      players: this.serializePlayers()
    });
  }

  reportRoom() {
    try {
      const ns = getRoomNamespace(this.env);
      if (!ns) return;
      const mmId = ns.idFromName('__MATCHMAKER__');
      const mmStub = ns.get(mmId);
      const blue = [...this.clients.values()].filter(c => c.team === 'blue').length;
      const red = [...this.clients.values()].filter(c => c.team === 'red').length;
      mmStub.fetch('https://internal/register', {
        method: 'POST',
        body: JSON.stringify({
          region: this.region,
          mode: this.mode,
          roomCode: this.roomCode,
          count: this.clients.size,
          blue,
          red,
          maxPlayers: this.mode === 'dogfight' ? 2 : 12
        })
      }).catch(() => {});
    } catch {}
  }
}
