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

const MAP_POOL = [
  'mountain',
  'desert',
  'archipelago',
  'volcano',
  'tundra',
  'skyline',
  'ocean',
  'cloudsea'
];
const VALID_MAPS = new Set(MAP_POOL);
const VALID_DIFFS = new Set(['easy', 'medium', 'hard']);

// Matches real aircraft IDs in src/config/aircraft.js
const DEFAULT_AIRCRAFT = 'f_kestrel';
const BOT_AIRCRAFT_POOL = [
  'f_kestrel',
  'f_valkyrie',
  'f_corsair',
  'f_dart',
  'f_talon',
  'f_mirage',
  'f_tempest',
  'f_raptor',
  'f_spectre'
];

const BLUE_BOT_NAMES = ['Viper-1', 'Falcon-2', 'Kestrel-3', 'Hawk-4', 'Atlas-5', 'Nova-6'];
const RED_BOT_NAMES = ['Raven-1', 'Jackal-2', 'Talon-3', 'Kobra-4', 'Wraith-5', 'Onyx-6'];

const MAX_PARTY_PLAYERS = 12;
const MAX_PUBLIC_PLAYERS = 12;
const MAX_DOGFIGHT_PLAYERS = 2;
const TARGET_PUBLIC_PER_TEAM = 3;
const TARGET_DOGFIGHT_PER_TEAM = 1;

const ROUND_MS_DEFAULT = 300_000; // 5 min
const ROUND_MS_ESCORT = 180_000;  // 3 min
const RESULTS_MS_PARTY = 10_000;  // 10s party lobby return countdown
const DEATH_DEDUPE_MS = 1_500;
const MATCH_PROBE_LIMIT = 10;

function pickRandomMap() {
  return MAP_POOL[Math.floor(Math.random() * MAP_POOL.length)];
}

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

function cleanAircraft(raw, fallback = DEFAULT_AIRCRAFT) {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32);
  return cleaned || fallback;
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
      return jsonResponse({ ok: true, service: 'skybreak-worker', status: 'online', maps: MAP_POOL });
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
              maxPlayers,
              map: st.map || null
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
              maxPlayers,
              map: st.map || null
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
              maxPlayers,
              map: null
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
        maxPlayers,
        map: null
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
    /** @type {Map<string, object>} */
    this.bots = new Map();

    this.kind = 'online'; // 'online' | 'party'
    this.region = 'EU';
    this.roomCode = 'PUB-1';
    this.mode = 'public'; // 'public' | 'dogfight' | partyConfig.mode
    this.map = null;      // Assigned randomly on fresh online room creation
    this.phase = 'waiting'; // 'lobby' | 'waiting' | 'playing' | 'results'
    this.hostId = null;
    this.aiHostId = null;
    this.dogfightWithAi = false;

    this.partyConfig = {
      mode: 'dogfight',
      map: 'mountain',
      aiEnabled: false,
      aiDiff: 'medium'
    };

    this.scores = { blue: 0, red: 0 };
    this.roundEndsAt = 0;
    this.roundTimer = null;
    this.resultsTimer = null;
    this.playerSeq = 0;
    this.botSeq = 0;
  }

  async fetch(request) {
    const url = new URL(request.url);

    // Internal matchmaking probe (count reflects REAL humans only)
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
        map: this.map,
        phase: this.phase,
        count: this.players.size,
        botCount: this.bots.size,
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

    // Initialize room identity and random map on first human player
    if (this.players.size === 0) {
      this.kind = incomingKind;
      this.roomCode = incomingRoom;
      this.region = incomingRegion;
      this.scores = { blue: 0, red: 0 };
      this.bots.clear();
      this.dogfightWithAi = false;
      this.clearTimers();

      if (this.kind === 'party') {
        this.mode = this.partyConfig.mode;
        this.map = this.partyConfig.map || 'mountain';
        this.phase = 'lobby';
        this.roundEndsAt = 0;
      } else {
        this.mode = incomingMode;
        this.map = pickRandomMap();
        if (this.mode === 'dogfight') {
          this.phase = 'waiting';
          this.roundEndsAt = 0;
        } else {
          this.phase = 'playing';
          this.roundEndsAt = Date.now() + ROUND_MS_DEFAULT;
          this.scheduleRoundTimer();
        }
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

    // Balance team assignment across human pilots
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
    const aircraft = cleanAircraft(url.searchParams.get('aircraft'));

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    // If a new pilot joins an online public room sitting in results, open a live round for them
    // while leaving existing pilots safely on the results screen until they click Play On.
    const startedFromResults =
      this.kind === 'online' &&
      this.mode === 'public' &&
      this.phase === 'results';

    if (startedFromResults) {
      this.clearTimers();
      this.scores = { blue: 0, red: 0 };
      this.resetPlayerStatsAndQueues(true);
      this.resetBotStats();
      this.phase = 'playing';
      this.roundEndsAt = Date.now() + ROUND_MS_DEFAULT;
      this.scheduleRoundTimer();
    }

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
      inResults: false,
      queueIndex: this.computeNextQueueIndex(team),
      p: [0, 14.5, team === 'red' ? -155 : 155],
      q: [0, team === 'red' ? 1 : 0, 0, team === 'red' ? 0 : 1]
    };

    // Reconcile online AI backfill (public mode only) and elect authoritative AI host
    const isDogfightSecondHuman =
      this.kind === 'online' &&
      this.mode === 'dogfight' &&
      this.players.size === 2 &&
      (this.phase === 'waiting' || this.dogfightWithAi || this.phase === 'results');

    if (this.kind === 'online') {
      this.dogfightWithAi = false;
      this.reconcileBackfillBots(false);
    }
    this.electAiHost();

    // Send welcome packet to the newly joined pilot
    this.send(server, {
      type: 'welcome',
      id: player.id,
      kind: this.kind,
      region: this.region,
      roomCode: this.roomCode,
      mode: this.kind === 'party' ? this.partyConfig.mode : this.mode,
      map: this.getActiveMap(),
      team: player.team,
      queueIndex: player.queueIndex,
      phase: this.phase,
      hostId: this.hostId,
      aiHostId: this.aiHostId,
      waitingForHuman: this.isWaitingForHuman(),
      partyConfig: this.partyConfig,
      scores: this.scores,
      roundEndsAt: this.roundEndsAt,
      players: this.serializePlayers(),
      bots: this.serializeBots(),
      leaderboard: this.buildLeaderboard()
    });

    // Notify everyone else of the join + updated bots/leaderboard
    this.broadcast(
      {
        type: 'join',
        player: this.serializePlayer(player),
        map: this.getActiveMap(),
        phase: this.phase,
        waitingForHuman: this.isWaitingForHuman(),
        hostId: this.hostId,
        aiHostId: this.aiHostId,
        bots: this.serializeBots(),
        leaderboard: this.buildLeaderboard()
      },
      player.id
    );

    if (isDogfightSecondHuman) {
      this.startFreshRound(true, false);
    } else {
      if (startedFromResults) {
        this.broadcastPlayOnUpdate(player.id);
      }
      if (this.kind === 'online' && this.mode !== 'dogfight') {
        this.broadcastAiSync();
      }
    }
      }
      if (this.kind === 'online') {
        this.broadcastAiSync();
      }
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
            alive: player.inResults ? false : player.alive,
            kills: player.kills,
            deaths: player.deaths,
            inResults: Boolean(player.inResults)
          },
          player.id
        );
        break;
      }

      // ---- Authoritative AI Host State Sync ----
      case 'ai_state': {
        if (player.id !== this.aiHostId || this.phase !== 'playing') break;
        if (!Array.isArray(msg.bots)) break;

        const now = Date.now();
        const updates = [];
        for (const raw of msg.bots.slice(0, 12)) {
          if (!raw || typeof raw.id !== 'string') continue;
          const bot = this.bots.get(raw.id);
          if (!bot) continue;

          const p = cleanVec3(raw.p);
          const q = cleanQuat(raw.q);
          if (p) bot.p = p;
          if (q) bot.q = q;

          // Ignore stale "alive" flickers right after a server-confirmed death
          const inDeathWindow = bot.lastDeathAt > 0 && now - bot.lastDeathAt < DEATH_DEDUPE_MS;
          if (typeof raw.hp === 'number') {
            bot.hp = inDeathWindow ? 0 : clamp(raw.hp, 0, 500, bot.hp);
          }
          if (typeof raw.alive === 'boolean') {
            bot.alive = inDeathWindow ? false : raw.alive;
          }
          updates.push(this.serializeBot(bot));
        }

        if (updates.length > 0) {
          this.broadcast(
            {
              type: 'ai_state',
              aiHostId: this.aiHostId,
              bots: updates
            },
            player.id
          );
        }
        break;
      }

      // ---- PvP & AI Missile / Flare Sync ----
      case 'missile_fire': {
        if (this.phase !== 'playing' || player.inResults) break;
        const origin = cleanVec3(msg.origin);
        const dir = cleanVec3(msg.dir);
        if (!msg.missileId || !origin || !dir) break;

        let attackerId = player.id;
        let attackerName = player.name;
        let attackerTeam = player.team;

        if (msg.attackerId && player.id === this.aiHostId && this.bots.has(msg.attackerId)) {
          const bot = this.bots.get(msg.attackerId);
          attackerId = bot.id;
          attackerName = bot.name;
          attackerTeam = bot.team;
        }

        this.broadcast(
          {
            type: 'missile_fire',
            missileId: String(msg.missileId).slice(0, 64),
            attackerId,
            attackerName,
            attackerTeam,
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
        if (this.phase !== 'playing' || player.inResults) break;
        const pos = cleanVec3(msg.pos);
        const missileIds = Array.isArray(msg.missileIds)
          ? msg.missileIds.slice(0, 20).map(x => String(x).slice(0, 64))
          : [];

        let playerId = player.id;
        let playerName = player.name;
        if (msg.playerId && player.id === this.aiHostId && this.bots.has(msg.playerId)) {
          const bot = this.bots.get(msg.playerId);
          playerId = bot.id;
          playerName = bot.name;
        }

        this.broadcast(
          {
            type: 'flare_deploy',
            playerId,
            playerName,
            pos,
            missileIds
          },
          player.id
        );
        break;
      }

      // ---- Combat Hit (Human↔Human, Human→Bot, Bot→Human) ----
      case 'hit': {
        if (this.phase !== 'playing' || player.inResults) break;
        const dmg = clamp(msg.dmg, 0, 120, 0);
        if (dmg <= 0) break;

        let attackerId = player.id;
        let attackerName = player.name;
        let attackerTeam = player.team;

        if (msg.attackerId && player.id === this.aiHostId && this.bots.has(msg.attackerId)) {
          const botAttacker = this.bots.get(msg.attackerId);
          attackerId = botAttacker.id;
          attackerName = botAttacker.name;
          attackerTeam = botAttacker.team;
        }

        const humanTarget = this.players.get(msg.targetId);
        if (humanTarget) {
          if (humanTarget.inResults || !humanTarget.alive) break;
          if (humanTarget.id === attackerId || humanTarget.team === attackerTeam) break;
          this.send(humanTarget.ws, {
            type: 'hit',
            dmg,
            attackerId,
            attackerName,
            targetId: humanTarget.id
          });
          break;
        }

        const botTarget = this.bots.get(msg.targetId);
        if (botTarget && botTarget.alive && botTarget.team !== attackerTeam && this.aiHostId) {
          const aiHost = this.players.get(this.aiHostId);
          if (aiHost && !aiHost.inResults) {
            this.send(aiHost.ws, {
              type: 'hit',
              dmg,
              attackerId,
              attackerName,
              targetId: botTarget.id
            });
          }
        }
        break;
      }

      // ---- Death (Human died to Human, Bot, or Crash) ----
      case 'died': {
        if (this.phase !== 'playing' || player.inResults) break;
        const now = Date.now();
        if (player.lastDeathAt > 0 && now - player.lastDeathAt < DEATH_DEDUPE_MS) break;
        player.lastDeathAt = now;
        player.alive = false;
        player.hp = 0;
        player.deaths++;

        const humanKiller = msg.killerId ? this.players.get(msg.killerId) : null;
        const botKiller = !humanKiller && msg.killerId ? this.bots.get(msg.killerId) : null;
        let killerLabel = cleanName(msg.killerName || 'Terrain Crash');
        let resolvedKillerId = null;

        if (humanKiller && humanKiller.id !== player.id && humanKiller.team !== player.team) {
          humanKiller.kills++;
          killerLabel = humanKiller.name;
          resolvedKillerId = humanKiller.id;
          this.scores[humanKiller.team] = (this.scores[humanKiller.team] || 0) + 1;
        } else if (botKiller && botKiller.team !== player.team) {
          botKiller.kills++;
          killerLabel = botKiller.name;
          resolvedKillerId = botKiller.id;
          this.scores[botKiller.team] = (this.scores[botKiller.team] || 0) + 1;
        } else {
          const opp = player.team === 'blue' ? 'red' : 'blue';
          this.scores[opp] = (this.scores[opp] || 0) + 1;
        }

        this.broadcastKill({
          killer: killerLabel,
          victim: player.name,
          killerId: resolvedKillerId,
          victimId: player.id
        });
        this.checkWinCondition();
        break;
      }

      // ---- AI / Bot Downed (Human→Bot or Bot→Bot) ----
      case 'bot_kill':
      case 'kill': {
        if (this.phase !== 'playing' || player.inResults) break;
        const now = Date.now();

        const botVictim = msg.victimId ? this.bots.get(msg.victimId) : null;
        if (botVictim) {
          if (botVictim.lastDeathAt > 0 && now - botVictim.lastDeathAt < DEATH_DEDUPE_MS) break;

          const humanKiller = msg.killerId ? this.players.get(msg.killerId) : player;
          const botKiller = msg.killerId && !this.players.has(msg.killerId)
            ? this.bots.get(msg.killerId)
            : null;

          if (botKiller && player.id !== this.aiHostId) break;
          if (botKiller && botKiller.team === botVictim.team) break;

          botVictim.lastDeathAt = now;
          botVictim.deaths++;
          botVictim.alive = false;
          botVictim.hp = 0;

          let killerLabel = cleanName(msg.killerName || 'Pilot');
          let resolvedKillerId = null;

          if (botKiller && botKiller.team !== botVictim.team) {
            botKiller.kills++;
            killerLabel = botKiller.name;
            resolvedKillerId = botKiller.id;
            this.scores[botKiller.team] = (this.scores[botKiller.team] || 0) + 1;
          } else if (humanKiller && humanKiller.team !== botVictim.team) {
            humanKiller.kills++;
            killerLabel = humanKiller.name;
            resolvedKillerId = humanKiller.id;
            this.scores[humanKiller.team] = (this.scores[humanKiller.team] || 0) + 1;
          } else {
            const opp = botVictim.team === 'blue' ? 'red' : 'blue';
            this.scores[opp] = (this.scores[opp] || 0) + 1;
          }

          this.broadcastKill({
            killer: killerLabel,
            victim: botVictim.name,
            killerId: resolvedKillerId,
            victimId: botVictim.id
          });
          this.checkWinCondition();
          break;
        }

        // Legacy fallback for local party AI wave/escort kills
        const killer = msg.killerId ? (this.players.get(msg.killerId) || player) : player;
        if (killer.team) {
          killer.kills++;
          this.scores[killer.team] = (this.scores[killer.team] || 0) + 1;
        }
        this.broadcastKill({
          killer: killer.name,
          victim: cleanName(msg.victim || 'Bandit'),
          killerId: killer.id,
          victimId: msg.victimId ? String(msg.victimId).slice(0, 64) : null
        });
        this.checkWinCondition();
        break;
      }

      // ---- Stay-in-Server Play On ----
      case 'play_on': {
        this.handlePlayOn(player);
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
        this.map = this.partyConfig.map;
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

        this.clearTimers();
        this.mode = this.partyConfig.mode;
        this.map = this.partyConfig.map || 'mountain';
        this.phase = 'playing';
        this.scores = { blue: 0, red: 0 };
        this.bots.clear();
        this.resetPlayerStatsAndQueues(false);
        this.electAiHost();

        const dur = roundDurationForMode(this.mode);
        this.roundEndsAt = dur > 0 ? Date.now() + dur : 0;
        if (dur > 0) this.scheduleRoundTimer();

        this.broadcast({
          type: 'party_match_start',
          partyConfig: this.partyConfig,
          map: this.map,
          aiHostId: this.aiHostId,
          players: this.serializePlayers(),
          bots: this.serializeBots(),
          leaderboard: this.buildLeaderboard(),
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

        this.clearTimers();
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
  // PLAY ON & ROUND LIFECYCLE
  // =========================================================
  handlePlayOn(player) {
    if (this.kind === 'party') {
      if (player.id === this.hostId) this.returnPartyToLobby();
      return;
    }

    // Online public & online dogfight: keep everyone connected in the same server
    if (this.phase === 'results') {
      this.clearTimers();
      this.phase = 'playing';
      this.scores = { blue: 0, red: 0 };
      this.resetPlayerStatsAndQueues(true); // Keep others in results until they click Play On
      this.resetBotStats();

      player.inResults = false;
      player.alive = true;
      player.hp = 100;

      if (this.kind === 'online') {
        this.dogfightWithAi = this.mode === 'dogfight' && this.players.size === 1;
        this.reconcileBackfillBots(false);
      }
      this.electAiHost();

      this.roundEndsAt = Date.now() + ROUND_MS_DEFAULT;
      this.scheduleRoundTimer();

      this.send(player.ws, this.buildRoundResetPacket(false));
      this.broadcastPlayOnUpdate(player.id);
      return;
    }

    if (this.phase === 'playing' && player.inResults) {
      player.inResults = false;
      player.alive = true;
      player.hp = 100;
      const hostChanged = this.electAiHost();

      // Drop directly into the ongoing round without resetting live scores
      this.send(player.ws, this.buildRoundResetPacket(false));
      if (hostChanged) this.broadcastAiSync();
      this.broadcastPlayOnUpdate(null, true);
    }
  }

  broadcastPlayOnUpdate(excludeId = null, onlyInResults = false) {
    const readyCount = Array.from(this.players.values()).filter(p => !p.inResults).length;
    for (const other of this.players.values()) {
      if (excludeId && other.id === excludeId) continue;
      if (onlyInResults && !other.inResults) continue;
      this.send(other.ws, {
        type: 'play_on_update',
        roundLive: true,
        readyCount,
        totalCount: this.players.size,
        roundEndsAt: this.roundEndsAt,
        map: this.getActiveMap()
      });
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
    this.clearTimers();

    const winner = this.scores.blue > this.scores.red
      ? 'BLUE SQUADRON WINS'
      : this.scores.red > this.scores.blue
        ? 'RED SQUADRON WINS'
        : 'DRAW';

    const leaderboard = this.buildLeaderboard();

    // Mark every connected pilot as viewing results
    for (const p of this.players.values()) {
      p.inResults = true;
    }

    const stayInServer = this.kind === 'online';
    const resultsEndsAt = stayInServer ? 0 : Date.now() + RESULTS_MS_PARTY;

    this.broadcast({
      type: 'round_over',
      winner,
      map: this.getActiveMap(),
      scores: this.scores,
      leaderboard,
      players: this.serializePlayers(),
      bots: this.serializeBots(),
      resultsEndsAt,
      stayInServer,
      allowPlayOn: stayInServer
    });

    // Only party rooms auto-return to lobby after 10s; online rooms stay open for Play On
    if (!stayInServer) {
      this.resultsTimer = setTimeout(() => {
        this.resultsTimer = null;
        if (this.players.size === 0) return;
        this.returnPartyToLobby();
      }, RESULTS_MS_PARTY);
    }
  }

  startFreshRound(opponentJoined = false, pickNewMap = false) {
    this.clearTimers();
    this.phase = 'playing';
    this.scores = { blue: 0, red: 0 };
    if (pickNewMap && this.kind === 'online') {
      this.map = pickRandomMap();
    }
    this.resetPlayerStatsAndQueues(false);
    this.resetBotStats();

    if (this.kind === 'online') {
      this.dogfightWithAi = this.mode === 'dogfight' && this.players.size === 1;
      this.reconcileBackfillBots(false);
    }
    this.electAiHost();

    this.roundEndsAt = Date.now() + ROUND_MS_DEFAULT;
    this.scheduleRoundTimer();

    this.broadcast(this.buildRoundResetPacket(opponentJoined));
  }

  returnPartyToLobby() {
    this.clearTimers();
    this.phase = 'lobby';
    this.scores = { blue: 0, red: 0 };
    this.roundEndsAt = 0;
    this.bots.clear();
    this.resetPlayerStatsAndQueues(false);
    this.electAiHost();

    this.broadcast({
      type: 'party_return_lobby',
      hostId: this.hostId,
      map: this.getActiveMap(),
      partyConfig: this.partyConfig,
      players: this.serializePlayers(),
      bots: [],
      leaderboard: this.buildLeaderboard()
    });
  }

  // =========================================================
  // DISCONNECT, AI BACKFILL & HELPERS
  // =========================================================
  handleLeave(id) {
    if (!this.players.has(id)) return;
    this.players.delete(id);

    if (this.hostId === id) {
      this.hostId = this.players.keys().next().value || null;
    }

    if (this.players.size === 0) {
      this.clearTimers();
      this.bots.clear();
      this.map = null;
      this.aiHostId = null;
      this.dogfightWithAi = false;
      this.scores = { blue: 0, red: 0 };
      this.roundEndsAt = 0;
      this.phase = this.kind === 'party' ? 'lobby' : 'waiting';
      return;
    }

    if (this.kind === 'online') {
      if (this.mode === 'dogfight' && this.players.size === 1) {
        this.dogfightWithAi = true;
      }
      this.reconcileBackfillBots(false);
    }
    this.electAiHost();

    this.broadcast({
      type: 'leave',
      id,
      map: this.getActiveMap(),
      hostId: this.hostId,
      aiHostId: this.aiHostId,
      bots: this.serializeBots(),
      leaderboard: this.buildLeaderboard()
    });

    if (this.kind === 'online' && this.mode === 'dogfight' && this.players.size === 1) {
      this.broadcast({ type: 'waiting_opponent', aiBackfill: true });
    }
    if (this.kind === 'online') {
      this.broadcastAiSync();
    }
  }

  reconcileBackfillBots(broadcastAfter = true) {
    if (this.kind !== 'online') return;

    const targetPerTeam = this.mode === 'dogfight'
      ? TARGET_DOGFIGHT_PER_TEAM
      : TARGET_PUBLIC_PER_TEAM;

    let blueHumans = 0;
    let redHumans = 0;
    for (const p of this.players.values()) {
      if (p.team === 'red') redHumans++;
      else blueHumans++;
    }

    const needBlue = Math.max(0, targetPerTeam - blueHumans);
    const needRed = Math.max(0, targetPerTeam - redHumans);

    const blueBots = [];
    const redBots = [];
    for (const b of this.bots.values()) {
      if (b.team === 'red') redBots.push(b);
      else blueBots.push(b);
    }

    let changed = false;

    while (blueBots.length > needBlue) {
      const removed = blueBots.pop();
      this.bots.delete(removed.id);
      changed = true;
    }
    while (redBots.length > needRed) {
      const removed = redBots.pop();
      this.bots.delete(removed.id);
      changed = true;
    }

    while (blueBots.length < needBlue) {
      const bot = this.createBot('blue', blueBots);
      this.bots.set(bot.id, bot);
      blueBots.push(bot);
      changed = true;
    }
    while (redBots.length < needRed) {
      const bot = this.createBot('red', redBots);
      this.bots.set(bot.id, bot);
      redBots.push(bot);
      changed = true;
    }

    // Keep bot spawn slots clear of human runway slots
    let bIdx = blueHumans;
    for (const b of blueBots) b.queueIndex = bIdx++;
    let rIdx = redHumans;
    for (const b of redBots) b.queueIndex = rIdx++;

    if (changed && broadcastAfter) {
      this.broadcastAiSync();
    }
  }

  createBot(team, existingTeamBots) {
    const names = team === 'red' ? RED_BOT_NAMES : BLUE_BOT_NAMES;
    const used = new Set(existingTeamBots.map(b => b.name));
    const name = names.find(n => !used.has(n)) || `${team === 'red' ? 'Red' : 'Blue'}-AI-${this.botSeq + 1}`;
    const seq = ++this.botSeq;
    const id = `bot-${team}-${seq}`;
    const slot = existingTeamBots.length;
    const zPos = team === 'red' ? -155 - slot * 22 : 155 + slot * 22;
    const aircraft = BOT_AIRCRAFT_POOL[(seq - 1) % BOT_AIRCRAFT_POOL.length];

    return {
      id,
      name,
      team,
      aircraft,
      hp: 100,
      alive: true,
      kills: 0,
      deaths: 0,
      lastDeathAt: 0,
      queueIndex: slot,
      isBot: true,
      p: [slot * 26 - 26, 200, zPos],
      q: [0, team === 'red' ? 1 : 0, 0, team === 'red' ? 0 : 1]
    };
  }

  electAiHost() {
    const current = this.aiHostId ? this.players.get(this.aiHostId) : null;
    if (current && !current.inResults) return false;

    let next = null;
    for (const p of this.players.values()) {
      if (!p.inResults) {
        next = p.id;
        break;
      }
    }
    if (!next) {
      next = this.hostId || this.players.keys().next().value || null;
    }

    const changed = next !== this.aiHostId;
    this.aiHostId = next;
    return changed;
  }

  resetPlayerStatsAndQueues(keepInResults = false) {
    const counts = { blue: 0, red: 0 };
    for (const p of this.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.hp = 100;
      p.alive = true;
      p.lastDeathAt = 0;
      p.inResults = Boolean(keepInResults);
      p.queueIndex = counts[p.team]++;
    }
  }

  resetBotStats() {
    for (const b of this.bots.values()) {
      b.kills = 0;
      b.deaths = 0;
      b.hp = 100;
      b.alive = true;
      b.lastDeathAt = 0;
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

  getActiveMap() {
    if (this.kind === 'party') return this.partyConfig.map || 'mountain';
    return this.map || 'mountain';
  }

  scheduleRoundTimer() {
    if (this.roundTimer) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
    if (this.roundEndsAt <= 0) return;
    const ms = Math.max(250, this.roundEndsAt - Date.now());
    this.roundTimer = setTimeout(() => {
      this.roundTimer = null;
      if (this.players.size === 0 || this.phase !== 'playing') return;
      this.endRound();
    }, ms);
  }

  clearTimers() {
    if (this.resultsTimer) {
      clearTimeout(this.resultsTimer);
      this.resultsTimer = null;
    }
    if (this.roundTimer) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
  }

  buildRoundResetPacket(opponentJoined = false) {
    return {
      type: 'round_reset',
      map: this.getActiveMap(),
      scores: this.scores,
      roundEndsAt: this.roundEndsAt,
      aiHostId: this.aiHostId,
      waitingForHuman: this.dogfightWithAi,
      opponentJoined: Boolean(opponentJoined),
      players: this.serializePlayers(),
      bots: this.serializeBots(),
      leaderboard: this.buildLeaderboard()
    };
  }

  broadcastKill({ killer, victim, killerId, victimId }) {
    this.broadcast({
      type: 'kill',
      killer,
      victim,
      killerId,
      victimId,
      scores: this.scores,
      players: this.serializePlayers(),
      bots: this.serializeBots(),
      leaderboard: this.buildLeaderboard()
    });
  }

  broadcastAiSync() {
    this.broadcast({
      type: 'ai_sync',
      aiHostId: this.aiHostId,
      waitingForHuman: this.dogfightWithAi,
      scores: this.scores,
      bots: this.serializeBots(),
      players: this.serializePlayers(),
      leaderboard: this.buildLeaderboard()
    });
  }

  broadcastPartyState() {
    this.broadcast({
      type: 'party_state',
      hostId: this.hostId,
      map: this.getActiveMap(),
      partyConfig: this.partyConfig,
      players: this.serializePlayers()
    });
  }

  buildLeaderboard() {
    const entries = [];
    for (const p of this.players.values()) {
      entries.push({
        id: p.id,
        name: p.name,
        team: p.team,
        kills: p.kills,
        deaths: p.deaths,
        isBot: false
      });
    }
    for (const b of this.bots.values()) {
      entries.push({
        id: b.id,
        name: b.name,
        team: b.team,
        kills: b.kills,
        deaths: b.deaths,
        isBot: true
      });
    }
    return entries.sort(
      (a, b) => (b.kills - a.kills) || (a.deaths - b.deaths) || a.name.localeCompare(b.name)
    );
  }

  serializePlayer(p) {
    return {
      id: p.id,
      name: p.name,
      team: p.team,
      aircraft: p.aircraft,
      hp: p.hp,
      alive: p.inResults ? false : p.alive,
      kills: p.kills,
      deaths: p.deaths,
      queueIndex: p.queueIndex,
      inResults: Boolean(p.inResults),
      isBot: false,
      p: p.p,
      q: p.q
    };
  }

  serializeBot(b) {
    return {
      id: b.id,
      name: b.name,
      team: b.team,
      aircraft: b.aircraft,
      hp: b.hp,
      alive: b.alive,
      kills: b.kills,
      deaths: b.deaths,
      queueIndex: b.queueIndex,
      isBot: true,
      p: b.p,
      q: b.q
    };
  }

  serializePlayers() {
    return Array.from(this.players.values()).map(p => this.serializePlayer(p));
  }

  serializeBots() {
    return Array.from(this.bots.values()).map(b => this.serializeBot(b));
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
