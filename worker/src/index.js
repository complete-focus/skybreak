const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const VALID_MODES = new Set([
  'dogfight',
  'air_superiority',
  'survival',
  'escort',
  'patrol',
  'free_flight'
]);

const VALID_MAPS = new Set(['mountain', 'desert', 'arctic', 'islands', 'canyon', 'coast']);
const VALID_DIFFS = new Set(['easy', 'medium', 'hard']);

const MAX_PARTY_PLAYERS = 12;
const MAX_PUBLIC_PLAYERS = 12;
const MAX_DOGFIGHT_PLAYERS = 2;
const ROUND_MS_DEFAULT = 300_000; // 5 min
const ROUND_MS_ESCORT = 180_000;  // 3 min
const RESULTS_MS = 10_000;        // 10s post-round screen
const MATCH_PROBE_LIMIT = 10;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...CORS_HEADERS
    }
  });
}

function getRoomNamespace(env) {
  return env.GAME_ROOMS || env.ROOMS || env.GAME_ROOM || env.ROOM || null;
}

function cleanRoomCode(raw, fallback = 'PUB-1') {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned || fallback;
}

function cleanRegion(raw) {
  const cleaned = String(raw || 'EU')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
  return cleaned || 'EU';
}

function cleanName(raw) {
  const cleaned = String(raw || 'Pilot')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 20);
  return cleaned || 'Pilot';
}

function cleanVec3(arr, fallback = null) {
  if (!Array.isArray(arr) || arr.length !== 3) return fallback;
  const x = Number(arr[0]);
  const y = Number(arr[1]);
  const z = Number(arr[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return fallback;
  return [x, y, z];
}

function cleanQuat(arr, fallback = null) {
  if (!Array.isArray(arr) || arr.length !== 4) return fallback;
  const x = Number(arr[0]);
  const y = Number(arr[1]);
  const z = Number(arr[2]);
  const w = Number(arr[3]);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(w)) {
    return fallback;
  }
  return [x, y, z, w];
}

function clamp(n, min, max, fallback = min) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function roundDurationForMode(mode) {
  if (mode === 'free_flight' || mode === 'survival' || mode === 'patrol') return 0;
  if (mode === 'escort') return ROUND_MS_ESCORT;
  return ROUND_MS_DEFAULT;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const ns = getRoomNamespace(env);

    // Health check
    if ((path === '/' || path === '/health') && request.headers.get('Upgrade') !== 'websocket') {
      return jsonResponse({ ok: true, service: 'skybreak-worker', status: 'online' });
    }

    if (!ns) {
      return jsonResponse(
        { ok: false, error: 'Durable Object binding not found (expected GAME_ROOMS or ROOMS).' },
        500
      );
    }

    // Matchmaking endpoint (used by NetworkClient.findRoom)
    if (path === '/find' || path === '/matchmake') {
      const region = cleanRegion(url.searchParams.get('region'));
      const mode = url.searchParams.get('mode') === 'dogfight' ? 'dogfight' : 'public';
      const partySize = Math.round(
        clamp(
          url.searchParams.get('size') ?? url.searchParams.get('count') ?? url.searchParams.get('partySize'),
          1,
          MAX_PARTY_PLAYERS,
          1
        )
      );

      const prefix = mode === 'dogfight' ? `${region}-DF` : `${region}-PUB`;
      const maxPlayers = mode === 'dogfight' ? MAX_DOGFIGHT_PLAYERS : MAX_PUBLIC_PLAYERS;
      let fallbackEmpty = null;

      for (let i = 1; i <= MATCH_PROBE_LIMIT; i++) {
        const roomCode = `${prefix}-${i}`;
        const stub = ns.get(ns.idFromName(`online:${region}:${roomCode}`));
        try {
          const res = await stub.fetch('https://internal/status');
          if (!res.ok) continue;
          const st = await res.json();

          // Don't drop pilots into a different mode room
          if (st.count > 0 && st.mode && st.mode !== mode) continue;

          const hasSpace = st.count + partySize <= maxPlayers;
          if (!hasSpace) continue;

          const chosenTeam = st.blueCount <= st.redCount ? 'blue' : 'red';

          // Prefer active/waiting rooms so pilots actually get matched together
          if (mode === 'dogfight' && st.count === 1) {
            return jsonResponse({
              ok: true,
              region,
              mode,
              roomCode,
              team: chosenTeam,
              count: st.count,
              maxPlayers
            });
          }
          if (mode === 'public' && st.count > 0) {
            return jsonResponse({
              ok: true,
              region,
              mode,
              roomCode,
              team: chosenTeam,
              count: st.count,
              maxPlayers
            });
          }
          if (!fallbackEmpty && st.count === 0) {
            fallbackEmpty = {
              ok: true,
              region,
              mode,
              roomCode,
              team: 'blue',
              count: 0,
              maxPlayers
            };
          }
        } catch {
          // Probe next slot
        }
      }

      if (fallbackEmpty) return jsonResponse(fallbackEmpty);

      // Overflow fresh room
      const roomCode = `${prefix}-${Math.floor(100 + Math.random() * 899)}`;
      return jsonResponse({
        ok: true,
        region,
        mode,
        roomCode,
        team: 'blue',
        count: 0,
        maxPlayers
      });
    }

    // WebSocket upgrade (accepts /ws or root /)
    if (request.headers.get('Upgrade') === 'websocket') {
      const rawKind = (url.searchParams.get('kind') || '').toLowerCase();
      const rawRoom = cleanRoomCode(
        url.searchParams.get('room'),
        rawKind === 'party' ? 'PRT-100' : 'PUB-1'
      );
      const kind = rawKind === 'party' ? 'party' : 'online';
      const region = cleanRegion(url.searchParams.get('region'));

      const doKey = kind === 'party' ? `party:${rawRoom}` : `online:${region}:${rawRoom}`;
      const stub = ns.get(ns.idFromName(doKey));
      return stub.fetch(request);
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  }
};

export class GameRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;

    /** @type {Map<string, object>} */
    this.players = new Map();

    this.kind = 'online'; // 'online' | 'party'
    this.region = 'EU';
    this.roomCode = 'PUB-1';
    this.mode = 'public'; // 'public' | 'dogfight' | partyConfig.mode
    this.phase = 'waiting'; // 'lobby' | 'waiting' | 'playing' | 'results'
    this.hostId = null;

    this.partyConfig = {
      mode: 'dogfight',
      map: 'mountain',
      aiEnabled: false,
      aiDiff: 'medium'
    };

    this.scores = { blue: 0, red: 0 };
    this.roundEndsAt = 0;
    this.resultsTimer = null;
    this.playerSeq = 0;
  }

  async fetch(request) {
    const url = new URL(request.url);

    // Internal matchmaking probe
    if (url.pathname === '/status') {
      let blueCount = 0;
      let redCount = 0;
      for (const p of this.players.values()) {
        if (p.team === 'red') redCount++;
        else blueCount++;
      }
      return jsonResponse({
        kind: this.kind,
        mode: this.mode,
        phase: this.phase,
        count: this.players.size,
        blueCount,
        redCount,
        roomCode: this.roomCode
      });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426, headers: CORS_HEADERS });
    }

    const rawKind = (url.searchParams.get('kind') || '').toLowerCase();
    const incomingKind = rawKind === 'party' ? 'party' : 'online';
    const incomingRoom = cleanRoomCode(
      url.searchParams.get('room'),
      incomingKind === 'party' ? 'PRT-100' : 'PUB-1'
    );
    const incomingRegion = cleanRegion(url.searchParams.get('region'));
    const incomingMode = url.searchParams.get('mode') === 'dogfight' ? 'dogfight' : 'public';

    // Initialize room identity on first player
    if (this.players.size === 0) {
      this.kind = incomingKind;
      this.roomCode = incomingRoom;
      this.region = incomingRegion;
      this.scores = { blue: 0, red: 0 };
      this.clearResultsTimer();
      if (this.kind === 'party') {
        this.mode = this.partyConfig.mode;
        this.phase = 'lobby';
        this.roundEndsAt = 0;
      } else {
        this.mode = incomingMode;
        this.phase = incomingMode === 'dogfight' ? 'waiting' : 'playing';
        this.roundEndsAt = incomingMode === 'public' ? Date.now() + ROUND_MS_DEFAULT : 0;
      }
    }

    const maxPlayers = this.kind === 'party'
      ? MAX_PARTY_PLAYERS
      : this.mode === 'dogfight'
        ? MAX_DOGFIGHT_PLAYERS
        : MAX_PUBLIC_PLAYERS;

    if (this.players.size >= maxPlayers) {
      return new Response('Room full', { status: 409, headers: CORS_HEADERS });
    }

    // Balance team assignment
    let blueCount = 0;
    let redCount = 0;
    for (const p of this.players.values()) {
      if (p.team === 'red') redCount++;
      else blueCount++;
    }

    const requestedTeam = (url.searchParams.get('team') || '').toLowerCase();
    let team;
    if (this.kind === 'online' && this.mode === 'dogfight') {
      team = blueCount <= redCount ? 'blue' : 'red';
    } else if (requestedTeam === 'blue' || requestedTeam === 'red') {
      team = requestedTeam;
    } else {
      team = blueCount <= redCount ? 'blue' : 'red';
    }

    const id = `p-${++this.playerSeq}-${Math.random().toString(36).slice(2, 6)}`;
    const name = cleanName(url.searchParams.get('name'));
    const aircraft = String(url.searchParams.get('aircraft') || 'f16').slice(0, 32);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const player = {
      id,
      ws: server,
      name,
      team,
      aircraft,
      hp: 100,
      alive: true,
      kills: 0,
      deaths: 0,
      lastDeathAt: 0,
      queueIndex: this.computeNextQueueIndex(team),
      p: [0, 14.5, team === 'red' ? -155 : 155],
      q: [0, team === 'red' ? 1 : 0, 0, team === 'red' ? 0 : 1]
    };

    this.players.set(id, player);
    if (!this.hostId || !this.players.has(this.hostId)) {
      this.hostId = id;
    }

    // Send welcome packet to the newly joined socket
    this.send(server, {
      type: 'welcome',
      id: player.id,
      kind: this.kind,
      region: this.region,
      roomCode: this.roomCode,
      mode: this.kind === 'party' ? this.partyConfig.mode : this.mode,
      team: player.team,
      queueIndex: player.queueIndex,
      phase: this.phase,
      hostId: this.hostId,
      partyConfig: this.partyConfig,
      scores: this.scores,
      roundEndsAt: this.roundEndsAt,
      players: this.serializePlayers()
    });

    // Notify everyone else
    this.broadcast(
      {
        type: 'join',
        player: this.serializePlayer(player),
        hostId: this.hostId
      },
      player.id
    );

    // Start online 1v1 dogfight automatically once both pilots arrive
    if (this.kind === 'online' && this.mode === 'dogfight' && this.players.size === 2 && this.phase === 'waiting') {
      this.startFreshRound();
    }

    server.addEventListener('message', (evt) => this.handleMessage(player, evt.data));
    server.addEventListener('close', () => this.handleLeave(player.id));
    server.addEventListener('error', () => this.handleLeave(player.id));

    return new Response(null, { status: 101, webSocket: client });
  }

  // =========================================================
  // MESSAGE HANDLER
  // =========================================================
  handleMessage(player, rawData) {
    let msg;
    try {
      msg = JSON.parse(typeof rawData === 'string' ? rawData : new TextDecoder().decode(rawData));
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'ping':
        this.send(player.ws, { type: 'pong', t: Date.now() });
        break;

      case 'state': {
        const p = cleanVec3(msg.p);
        const q = cleanQuat(msg.q);
        if (p) player.p = p;
        if (q) player.q = q;
        if (typeof msg.hp === 'number') player.hp = clamp(msg.hp, 0, 500, player.hp);
        if (typeof msg.alive === 'boolean') player.alive = msg.alive;

        this.broadcast(
          {
            type: 'state',
            id: player.id,
            name: player.name,
            team: player.team,
            aircraft: player.aircraft,
            p: player.p,
            q: player.q,
            hp: player.hp,
            alive: player.alive,
            kills: player.kills,
            deaths: player.deaths
          },
          player.id
        );
        break;
      }

      // ---- PvP Missile & Flare Sync ----
      case 'missile_fire': {
        const origin = cleanVec3(msg.origin);
        const dir = cleanVec3(msg.dir);
        if (!msg.missileId || !origin || !dir) break;

        this.broadcast(
          {
            type: 'missile_fire',
            missileId: String(msg.missileId).slice(0, 64),
            attackerId: player.id,
            attackerName: player.name,
            attackerTeam: player.team,
            targetId: msg.targetId ? String(msg.targetId).slice(0, 64) : null,
            origin,
            dir,
            speed: clamp(msg.speed, 120, 900, 355)
          },
          player.id
        );
        break;
      }

      case 'missile_end': {
        if (!msg.missileId) break;
        this.broadcast(
          {
            type: 'missile_end',
            missileId: String(msg.missileId).slice(0, 64),
            targetId: msg.targetId ? String(msg.targetId).slice(0, 64) : null,
            exploded: Boolean(msg.exploded)
          },
          player.id
        );
        break;
      }

      case 'flare_deploy': {
        const pos = cleanVec3(msg.pos);
        const missileIds = Array.isArray(msg.missileIds)
          ? msg.missileIds.slice(0, 20).map(x => String(x).slice(0, 64))
          : [];

        this.broadcast(
          {
            type: 'flare_deploy',
            playerId: player.id,
            playerName: player.name,
            pos,
            missileIds
          },
          player.id
        );
        break;
      }

      // ---- Combat Hit / Death / AI Kill ----
      case 'hit': {
        if (this.phase !== 'playing') break;
        const target = this.players.get(msg.targetId);
        if (!target || target.id === player.id || target.team === player.team) break;
        const dmg = clamp(msg.dmg, 0, 100, 0);
        if (dmg <= 0) break;

        this.send(target.ws, {
          type: 'hit',
          dmg,
          attackerId: player.id,
          attackerName: player.name
        });
        break;
      }

      case 'died': {
        if (this.phase !== 'playing') break;
        const now = Date.now();
        // Guard against duplicate death packets during the same crash/kill frame
        if (now - player.lastDeathAt < 1500) break;
        player.lastDeathAt = now;
        player.alive = false;
        player.hp = 0;
        player.deaths++;

        const killer = msg.killerId ? this.players.get(msg.killerId) : null;
        let killerLabel = cleanName(msg.killerName || 'Terrain Crash');

        if (killer && killer.id !== player.id && killer.team !== player.team) {
          killer.kills++;
          killerLabel = killer.name;
          this.scores[killer.team] = (this.scores[killer.team] || 0) + 1;
        } else {
          const opp = player.team === 'blue' ? 'red' : 'blue';
          this.scores[opp] = (this.scores[opp] || 0) + 1;
        }

        this.broadcast({
          type: 'kill',
          killer: killerLabel,
          victim: player.name,
          killerId: killer?.id || null,
          victimId: player.id,
          scores: this.scores,
          players: this.serializePlayers()
        });

        this.checkWinCondition();
        break;
      }

      case 'kill': {
        // Sent when a player shoots down an AI jet inside a party/multiplayer match
        if (this.phase !== 'playing') break;
        player.kills++;
        this.scores[player.team] = (this.scores[player.team] || 0) + 1;

        this.broadcast({
          type: 'kill',
          killer: player.name,
          victim: cleanName(msg.victim || 'Bandit'),
          killerId: player.id,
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

      // ---- Party Lobby Controls (Host-Only) ----
      case 'party_update': {
        if (this.kind !== 'party' || player.id !== this.hostId) break;
        if (VALID_MODES.has(msg.mode)) this.partyConfig.mode = msg.mode;
        if (VALID_MAPS.has(msg.map)) this.partyConfig.map = msg.map;
        if (typeof msg.aiEnabled === 'boolean') this.partyConfig.aiEnabled = msg.aiEnabled;
        if (VALID_DIFFS.has(msg.aiDiff)) this.partyConfig.aiDiff = msg.aiDiff;
        this.broadcastPartyState();
        break;
      }

      case 'party_set_team': {
        if (this.kind !== 'party' || player.id !== this.hostId) break;
        const target = this.players.get(msg.targetId);
        if (!target) break;
        target.team = msg.team === 'red' ? 'red' : 'blue';
        this.reassignQueueIndices();
        this.broadcastPartyState();
        break;
      }

      case 'party_start': {
        if (this.kind !== 'party' || player.id !== this.hostId) break;
        if (this.partyConfig.mode === 'dogfight' && this.players.size < 2 && !this.partyConfig.aiEnabled) {
          this.send(player.ws, {
            type: 'party_error',
            error: 'Dogfight needs at least 2 pilots or enable AI Bots.'
          });
          break;
        }

        this.clearResultsTimer();
        this.mode = this.partyConfig.mode;
        this.phase = 'playing';
        this.scores = { blue: 0, red: 0 };
        this.resetPlayerStatsAndQueues();
        const dur = roundDurationForMode(this.mode);
        this.roundEndsAt = dur > 0 ? Date.now() + dur : 0;

        this.broadcast({
          type: 'party_match_start',
          partyConfig: this.partyConfig,
          players: this.serializePlayers(),
          roundEndsAt: this.roundEndsAt
        });
        break;
      }

      case 'party_return_lobby': {
        if (this.kind !== 'party' || player.id !== this.hostId) break;
        this.returnPartyToLobby();
        break;
      }

      case 'party_queue_online': {
        if (this.kind !== 'party' || player.id !== this.hostId) break;
        const region = cleanRegion(msg.region);
        const roomCode = cleanRoomCode(msg.roomCode, `${region}-PUB-1`);
        const team = msg.team === 'red' ? 'red' : 'blue';
        const onlineMode = msg.onlineMode === 'dogfight' ? 'dogfight' : 'public';

        this.clearResultsTimer();
        this.broadcast({
          type: 'party_transfer',
          region,
          roomCode,
          team,
          onlineMode
        });
        break;
      }
    }
  }

  // =========================================================
  // DISCONNECT, ROUND END & HELPERS
  // =========================================================
  handleLeave(id) {
    if (!this.players.has(id)) return;
    this.players.delete(id);

    if (this.hostId === id) {
      this.hostId = this.players.keys().next().value || null;
    }

    this.broadcast({
      type: 'leave',
      id,
      hostId: this.hostId
    });

    if (this.players.size === 0) {
      this.clearResultsTimer();
      this.scores = { blue: 0, red: 0 };
      this.roundEndsAt = 0;
      this.phase = this.kind === 'party' ? 'lobby' : (this.mode === 'dogfight' ? 'waiting' : 'playing');
      return;
    }

    if (this.kind === 'online' && this.mode === 'dogfight' && this.players.size < 2) {
      this.clearResultsTimer();
      this.phase = 'waiting';
      this.roundEndsAt = 0;
      this.broadcast({ type: 'waiting_opponent' });
    }
  }

  checkWinCondition() {
    if (this.phase !== 'playing') return;
    const activeMode = this.kind === 'party' ? this.partyConfig.mode : this.mode;
    if (activeMode === 'dogfight' && (this.scores.blue >= 3 || this.scores.red >= 3)) {
      this.endRound();
    } else if (activeMode === 'air_superiority' && (this.scores.blue >= 15 || this.scores.red >= 15)) {
      this.endRound();
    }
  }

  endRound() {
    if (this.phase === 'results') return;
    this.phase = 'results';
    this.roundEndsAt = 0;
    this.clearResultsTimer();

    const winner = this.scores.blue > this.scores.red
      ? 'BLUE SQUADRON WINS'
      : this.scores.red > this.scores.blue
        ? 'RED SQUADRON WINS'
        : 'DRAW';

    const leaderboard = Array.from(this.players.values())
      .map(p => ({ id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths }))
      .sort((a, b) => (b.kills - a.kills) || (a.deaths - b.deaths));

    const resultsEndsAt = Date.now() + RESULTS_MS;

    this.broadcast({
      type: 'round_over',
      winner,
      scores: this.scores,
      leaderboard,
      resultsEndsAt
    });

    this.resultsTimer = setTimeout(() => {
      this.resultsTimer = null;
      if (this.players.size === 0) return;
      if (this.kind === 'party') {
        this.returnPartyToLobby();
      } else if (this.mode === 'dogfight' && this.players.size < 2) {
        this.phase = 'waiting';
        this.broadcast({ type: 'waiting_opponent' });
      } else {
        this.startFreshRound();
      }
    }, RESULTS_MS);
  }

  startFreshRound() {
    this.clearResultsTimer();
    this.phase = 'playing';
    this.scores = { blue: 0, red: 0 };
    this.resetPlayerStatsAndQueues();
    this.roundEndsAt = Date.now() + ROUND_MS_DEFAULT;

    this.broadcast({
      type: 'round_reset',
      scores: this.scores,
      roundEndsAt: this.roundEndsAt,
      players: this.serializePlayers()
    });
  }

  returnPartyToLobby() {
    this.clearResultsTimer();
    this.phase = 'lobby';
    this.scores = { blue: 0, red: 0 };
    this.roundEndsAt = 0;
    this.resetPlayerStatsAndQueues();

    this.broadcast({
      type: 'party_return_lobby',
      hostId: this.hostId,
      partyConfig: this.partyConfig,
      players: this.serializePlayers()
    });
  }

  resetPlayerStatsAndQueues() {
    const counts = { blue: 0, red: 0 };
    for (const p of this.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.hp = 100;
      p.alive = true;
      p.lastDeathAt = 0;
      p.queueIndex = counts[p.team]++;
    }
  }

  reassignQueueIndices() {
    const counts = { blue: 0, red: 0 };
    for (const p of this.players.values()) {
      p.queueIndex = counts[p.team]++;
    }
  }

  computeNextQueueIndex(team) {
    let count = 0;
    for (const p of this.players.values()) {
      if (p.team === team) count++;
    }
    return count;
  }

  clearResultsTimer() {
    if (this.resultsTimer) {
      clearTimeout(this.resultsTimer);
      this.resultsTimer = null;
    }
  }

  broadcastPartyState() {
    this.broadcast({
      type: 'party_state',
      hostId: this.hostId,
      partyConfig: this.partyConfig,
      players: this.serializePlayers()
    });
  }

  serializePlayer(p) {
    return {
      id: p.id,
      name: p.name,
      team: p.team,
      aircraft: p.aircraft,
      hp: p.hp,
      alive: p.alive,
      kills: p.kills,
      deaths: p.deaths,
      queueIndex: p.queueIndex,
      p: p.p,
      q: p.q
    };
  }

  serializePlayers() {
    return Array.from(this.players.values()).map(p => this.serializePlayer(p));
  }

  send(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Socket already closing
    }
  }

  broadcast(payload, excludeId = null) {
    const encoded = JSON.stringify(payload);
    for (const p of this.players.values()) {
      if (p.id === excludeId) continue;
      try {
        p.ws.send(encoded);
      } catch {
        // Ignore broken sockets; close handler cleans them up
      }
    }
  }
}
