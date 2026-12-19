const ROOM_PREFIX = {
  party: 'PARTY',
  dogfight: 'DF',
  standard: 'STD'
};

function makeCode(prefix) {
  return `${prefix}-${Math.floor(100 + Math.random() * 899)}`;
}

function cleanCode(raw, fallback) {
  const cleaned = String(raw || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
  return cleaned || fallback;
}

function mmRoomId(env, region, mode) {
  const m = mode === 'dogfight' ? 'DOGFIGHT' : 'STANDARD';
  return env.GAME_ROOMS.idFromName(`MM-${region}-${m}`);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Lightweight matchmaking API (uses existing GAME_ROOMS binding)
    if (url.pathname === '/api/match') {
      const region = (url.searchParams.get('region') || 'EU').toUpperCase();
      const mode = url.searchParams.get('mode') === 'dogfight' ? 'dogfight' : 'standard';
      const count = Math.max(1, Math.min(12, Number(url.searchParams.get('count')) || 1));
      const stub = env.GAME_ROOMS.get(mmRoomId(env, region, mode));
      return stub.fetch(`https://internal/mm-find?region=${encodeURIComponent(region)}&mode=${mode}&count=${count}`);
    }

    if (url.pathname === '/ws') {
      const region = (url.searchParams.get('region') || 'EU').toUpperCase();
      const modeRaw = (url.searchParams.get('mode') || 'standard').toLowerCase();
      const mode = modeRaw === 'party' ? 'party' : modeRaw === 'dogfight' ? 'dogfight' : 'standard';
      const room = cleanCode(url.searchParams.get('room'), mode === 'dogfight' ? 'DUEL' : 'PUBLIC');
      const id = env.GAME_ROOMS.idFromName(`${region}-${ROOM_PREFIX[mode]}-${room}`);
      const stub = env.GAME_ROOMS.get(id);
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  }
};

export class GameRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;

    // Matchmaker registry (used only when this DO is an MM-* instance)
    this.registry = new Map();

    // Active game/party room state
    this.players = new Map();
    this.scores = { blue: 0, red: 0 };
    this.mode = 'standard';
    this.region = 'EU';
    this.roomCode = 'PUBLIC';
    this.phase = 'waiting'; // 'lobby' | 'waiting' | 'playing' | 'ended'
    this.hostId = null;
    this.roundEndsAt = 0;
    this.intermissionEndsAt = 0;
    this.targetKills = 0;
    this.roundWinner = null;
    this.roundReason = null;
    this.lastMatchResult = null;
    this.tickTimer = null;

    // Party lobby configuration
    this.partyConfig = {
      mode: 'dogfight',
      map: 'mountain',
      aiEnabled: false,
      aiCount: 2,
      difficulty: 'medium'
    };
  }

  async fetch(request) {
    const url = new URL(request.url);

    // Internal matchmaker endpoints
    if (url.pathname === '/mm-find') {
      return this.handleMatchFind(url);
    }
    if (url.pathname === '/mm-update' && request.method === 'POST') {
      return this.handleMatchUpdate(request);
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const region = (url.searchParams.get('region') || 'EU').toUpperCase();
    const modeRaw = (url.searchParams.get('mode') || 'standard').toLowerCase();
    const mode = modeRaw === 'party' ? 'party' : modeRaw === 'dogfight' ? 'dogfight' : 'standard';
    const room = cleanCode(url.searchParams.get('room'), 'PUBLIC');

    if (this.players.size === 0) {
      this.mode = mode;
      this.region = region;
      this.roomCode = room;
      this.phase = mode === 'party' ? 'lobby' : mode === 'dogfight' ? 'waiting' : 'playing';
      this.scores = { blue: 0, red: 0 };
      this.roundEndsAt = mode === 'standard' ? Date.now() + 300_000 : 0;
      this.targetKills = mode === 'dogfight' ? 3 : 0;
      this.hostId = null;
    }

    const maxPlayers = this.mode === 'dogfight' ? 2 : 12;
    if (this.players.size >= maxPlayers) {
      return new Response(`Room is full (${maxPlayers}/${maxPlayers} max)`, { status: 403 });
    }

    // Lazily enforce timer checks
    this.checkTimers();

    const id = crypto.randomUUID().slice(0, 8);
    const name = (url.searchParams.get('name') || 'Pilot').replace(/[<>]/g, '').trim().slice(0, 16) || 'Pilot';
    const aircraft = url.searchParams.get('aircraft') || 'f_valkyrie';

    let team = url.searchParams.get('team') === 'red' ? 'red' : 'blue';
    if (this.mode === 'dogfight') {
      const hasBlue = Array.from(this.players.values()).some(p => p.team === 'blue');
      team = hasBlue ? 'red' : 'blue';
    }

    if (!this.hostId) this.hostId = id;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const queueIndex = this.players.size;
    const player = {
      id,
      name,
      team,
      aircraft,
      kills: 0,
      deaths: 0,
      hp: 100,
      alive: true,
      shield: true,
      p: [0, 26, 250 + queueIndex * 34],
      q: [0, 0, 0, 1],
      ws: server
    };
    this.players.set(id, player);
    this.ensureTickTimer();

    // Send welcome snapshot
    server.send(JSON.stringify({
      type: 'welcome',
      id,
      room: this.roomCode,
      region: this.region,
      mode: this.mode,
      phase: this.phase,
      team: player.team,
      hostId: this.hostId,
      queueIndex,
      roundEndsAt: this.roundEndsAt,
      intermissionEndsAt: this.intermissionEndsAt,
      targetKills: this.targetKills,
      scores: this.scores,
      partyConfig: this.partyConfig,
      lastMatchResult: this.phase === 'ended' ? this.lastMatchResult : null,
      players: this.serializePlayers()
    }));

    this.broadcast({ type: 'join', player: this.publicPlayer(player), hostId: this.hostId }, id);
    if (this.mode === 'party') {
      this.broadcastPartyState();
    }

    // Start 1v1 dogfight automatically once both players are connected
    if (this.mode === 'dogfight' && this.players.size === 2 && this.phase === 'waiting') {
      this.startRound();
    }

    this.reportToMatchmaker();

    server.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.checkTimers();

        if (msg.type === 'state' && Array.isArray(msg.p) && Array.isArray(msg.q)) {
          player.p = msg.p.map(n => Math.max(-5500, Math.min(5500, Number(n) || 0)));
          player.q = msg.q.map(n => Number(n) || 0);
          player.hp = Math.max(0, Math.min(500, Number(msg.hp) || 0));
          player.alive = msg.alive !== false;
          player.shield = Boolean(msg.shield);
          this.broadcast({
            type: 'state',
            id,
            p: player.p,
            q: player.q,
            hp: player.hp,
            alive: player.alive,
            shield: player.shield
          }, id);
        } else if (msg.type === 'damage' && this.phase === 'playing') {
          const target = this.players.get(msg.targetId);
          if (target && target.id !== id && target.team !== player.team && !target.shield) {
            const dmg = Math.max(1, Math.min(180, Number(msg.dmg) || 0));
            try {
              target.ws.send(JSON.stringify({
                type: 'damage',
                ownerId: id,
                ownerName: player.name,
                dmg,
                weapon: msg.weapon === 'missile' ? 'missile' : 'cannon'
              }));
            } catch {}
          }
        } else if (msg.type === 'died' && this.phase === 'playing') {
          player.deaths++;
          player.alive = false;
          player.hp = 0;

          const killer = msg.killerId ? this.players.get(msg.killerId) : null;
          let killerName = msg.cause === 'crash' ? 'Terrain' : 'Enemy';
          if (killer && killer.id !== player.id) {
            killer.kills++;
            this.scores[killer.team] = (this.scores[killer.team] || 0) + 1;
            killerName = killer.name;
          } else {
            const opp = player.team === 'blue' ? 'red' : 'blue';
            if (this.mode === 'dogfight' || this.mode === 'standard') {
              this.scores[opp] = (this.scores[opp] || 0) + 1;
            } else if (this.mode === 'party' && this.partyConfig.mode !== 'free_flight') {
              this.scores[opp] = (this.scores[opp] || 0) + 1;
            }
          }

          this.broadcast({
            type: 'kill',
            killer: killerName,
            victim: player.name,
            cause: msg.cause || 'combat',
            scores: this.scores,
            players: this.serializePlayers()
          });
          this.checkScoreWin();
        } else if (msg.type === 'ai_kill' && this.phase === 'playing') {
          // Only allow AI kill credit when playing a party mode with AI enabled
          if (this.mode === 'party' && this.partyConfig.aiEnabled) {
            player.kills++;
            this.scores[player.team] = (this.scores[player.team] || 0) + 1;
            this.broadcast({
              type: 'kill',
              killer: player.name,
              victim: String(msg.victim || 'AI').slice(0, 16),
              scores: this.scores,
              players: this.serializePlayers()
            });
            this.checkScoreWin();
          }
        } else if (msg.type === 'party_config' && this.mode === 'party' && id === this.hostId) {
          const allowedModes = ['dogfight', 'team_battle', 'air_superiority', 'survival', 'escort', 'free_flight'];
          if (allowedModes.includes(msg.mode)) this.partyConfig.mode = msg.mode;
          if (typeof msg.map === 'string') this.partyConfig.map = msg.map.slice(0, 20);
          if (typeof msg.aiEnabled === 'boolean') this.partyConfig.aiEnabled = msg.aiEnabled;
          if (msg.aiCount !== undefined) this.partyConfig.aiCount = Math.max(0, Math.min(8, Number(msg.aiCount) || 0));
          if (['easy', 'medium', 'hard'].includes(msg.difficulty)) this.partyConfig.difficulty = msg.difficulty;
          this.broadcastPartyState();
        } else if (msg.type === 'party_set_team' && this.mode === 'party' && id === this.hostId) {
          const target = this.players.get(msg.targetId);
          if (target) {
            target.team = msg.team === 'red' ? 'red' : 'blue';
            this.broadcastPartyState();
          }
        } else if (msg.type === 'party_start' && this.mode === 'party' && id === this.hostId) {
          this.startRound();
        } else if (msg.type === 'party_return_lobby' && this.mode === 'party' && id === this.hostId) {
          this.phase = 'lobby';
          this.roundEndsAt = 0;
          this.intermissionEndsAt = 0;
          this.broadcastPartyState();
        } else if (msg.type === 'party_queue' && this.mode === 'party' && id === this.hostId) {
          this.handlePartyQueue();
        }
      } catch {}
    });

    server.addEventListener('close', () => {
      this.players.delete(id);
      if (this.hostId === id) {
        this.hostId = this.players.keys().next().value || null;
      }

      this.broadcast({ type: 'leave', id, hostId: this.hostId });

      if (this.mode === 'party') {
        this.broadcastPartyState();
      } else if (this.mode === 'dogfight' && this.players.size < 2 && this.phase === 'playing') {
        this.phase = 'waiting';
        this.roundEndsAt = 0;
        this.broadcast({ type: 'waiting_opponent', players: this.serializePlayers() });
      }

      if (this.players.size === 0 && this.tickTimer) {
        clearInterval(this.tickTimer);
        this.tickTimer = null;
      }
      this.reportToMatchmaker();
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  ensureTickTimer() {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => this.checkTimers(), 1000);
  }

  checkTimers() {
    if (this.players.size === 0) return;
    const now = Date.now();
    if (this.phase === 'playing' && this.roundEndsAt > 0 && now >= this.roundEndsAt) {
      this.endRound('time_up');
    } else if (this.phase === 'ended' && this.intermissionEndsAt > 0 && now >= this.intermissionEndsAt) {
      if (this.mode === 'party') {
        this.phase = 'lobby';
        this.intermissionEndsAt = 0;
        this.broadcastPartyState();
      } else if (this.mode === 'dogfight' && this.players.size < 2) {
        this.phase = 'waiting';
        this.intermissionEndsAt = 0;
        this.broadcast({ type: 'waiting_opponent', players: this.serializePlayers() });
      } else {
        this.startRound();
      }
    }
  }

  checkScoreWin() {
    if (this.phase !== 'playing') return;
    if (this.mode === 'dogfight') {
      const top = Array.from(this.players.values()).find(p => p.kills >= 3);
      if (top) this.endRound('score_limit', top.name);
      else if (this.scores.blue >= 3 || this.scores.red >= 3) this.endRound('score_limit');
    } else if (this.mode === 'party') {
      if (this.partyConfig.mode === 'dogfight') {
        const top = Array.from(this.players.values()).find(p => p.kills >= 3);
        if (top) this.endRound('score_limit', top.name);
        else if (this.scores.blue >= 3 || this.scores.red >= 3) this.endRound('score_limit');
      } else if (this.partyConfig.mode === 'air_superiority') {
        if (this.scores.blue >= 10 || this.scores.red >= 10) this.endRound('score_limit');
      }
    }
  }

  startRound() {
    this.phase = 'playing';
    this.scores = { blue: 0, red: 0 };
    this.intermissionEndsAt = 0;
    this.roundWinner = null;
    this.roundReason = null;
    this.lastMatchResult = null;

    const effectiveMode = this.mode === 'party' ? this.partyConfig.mode : this.mode;
    const duration =
      effectiveMode === 'free_flight' ? 0 :
      effectiveMode === 'survival' ? 0 :
      effectiveMode === 'dogfight' ? 180_000 :
      effectiveMode === 'escort' ? 180_000 :
      300_000;
    this.targetKills = effectiveMode === 'dogfight' ? 3 : effectiveMode === 'air_superiority' ? 10 : 0;
    this.roundEndsAt = duration > 0 ? Date.now() + duration : 0;

    let idx = 0;
    for (const p of this.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.hp = 100;
      p.alive = true;
      p.p = [0, 26, 250 + idx * 34];
      idx++;
    }

    const payload = {
      type: this.mode === 'party' ? 'party_started' : 'round_reset',
      mode: this.mode,
      partyConfig: this.partyConfig,
      roundEndsAt: this.roundEndsAt,
      targetKills: this.targetKills,
      scores: this.scores,
      players: this.serializePlayers()
    };
    this.broadcast(payload);
    this.reportToMatchmaker();
  }

  endRound(reason, forcedWinnerName = null) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.roundEndsAt = 0;
    this.intermissionEndsAt = Date.now() + 12_000;
    this.roundReason = reason;

    const leaderboard = this.serializePlayers().sort((a, b) => (b.kills - a.kills) || (a.deaths - b.deaths));
    const effectiveMode = this.mode === 'party' ? this.partyConfig.mode : this.mode;

    let winner = 'draw';
    let winnerLabel = 'DRAW';
    if (effectiveMode === 'dogfight') {
      if (forcedWinnerName) {
        winner = 'player';
        winnerLabel = `${forcedWinnerName} WINS`;
      } else if (leaderboard.length >= 2 && leaderboard[0].kills !== leaderboard[1].kills) {
        winner = leaderboard[0].team;
        winnerLabel = `${leaderboard[0].name} WINS`;
      } else if (this.scores.blue > this.scores.red) {
        winner = 'blue';
        winnerLabel = 'BLUE WINS';
      } else if (this.scores.red > this.scores.blue) {
        winner = 'red';
        winnerLabel = 'RED WINS';
      }
    } else if (this.scores.blue > this.scores.red) {
      winner = 'blue';
      winnerLabel = 'BLUE SQUADRON WINS';
    } else if (this.scores.red > this.scores.blue) {
      winner = 'red';
      winnerLabel = 'RED SQUADRON WINS';
    }

    this.lastMatchResult = {
      winner,
      winnerLabel,
      reason,
      scores: { ...this.scores },
      leaderboard,
      intermissionEndsAt: this.intermissionEndsAt
    };

    this.broadcast({
      type: 'round_end',
      ...this.lastMatchResult
    });
    this.reportToMatchmaker();
  }

  async handlePartyQueue() {
    const count = Math.max(1, this.players.size);
    try {
      const mmId = mmRoomId(this.env, this.region, 'standard');
      const stub = this.env.GAME_ROOMS.get(mmId);
      const res = await stub.fetch(`https://internal/mm-find?region=${encodeURIComponent(this.region)}&mode=standard&count=${count}`);
      const data = await res.json();
      this.broadcast({
        type: 'party_queue_match',
        region: this.region,
        room: data.room,
        team: data.team
      });
    } catch {
      const fallback = makeCode('PUB');
      this.broadcast({
        type: 'party_queue_match',
        region: this.region,
        room: fallback,
        team: 'blue'
      });
    }
  }

  async reportToMatchmaker() {
    if (this.mode !== 'standard' && this.mode !== 'dogfight') return;
    try {
      let blueCount = 0;
      let redCount = 0;
      for (const p of this.players.values()) {
        if (p.team === 'blue') blueCount++;
        else redCount++;
      }
      const mmId = mmRoomId(this.env, this.region, this.mode);
      const stub = this.env.GAME_ROOMS.get(mmId);
      await stub.fetch('https://internal/mm-update', {
        method: 'POST',
        body: JSON.stringify({
          room: this.roomCode,
          mode: this.mode,
          count: this.players.size,
          maxPlayers: this.mode === 'dogfight' ? 2 : 12,
          blueCount,
          redCount,
          phase: this.phase
        })
      });
    } catch {}
  }

  handleMatchFind(url) {
    const mode = url.searchParams.get('mode') === 'dogfight' ? 'dogfight' : 'standard';
    const count = Math.max(1, Math.min(12, Number(url.searchParams.get('count')) || 1));
    const maxCap = mode === 'dogfight' ? 2 : 12;
    const now = Date.now();

    // Evict stale entries older than 12 minutes
    for (const [k, v] of this.registry.entries()) {
      if (now - v.updatedAt > 720_000 || v.count <= 0) this.registry.delete(k);
    }

    // Prefer the fullest non-full room that fits the requested party/player count
    let best = null;
    for (const info of this.registry.values()) {
      if (info.mode !== mode) continue;
      const free = (info.maxPlayers || maxCap) - info.count;
      if (free >= count && (!best || info.count > best.count)) {
        best = info;
      }
    }

    if (best) {
      const team = best.blueCount <= best.redCount ? 'blue' : 'red';
      // Optimistically update count so rapid parallel queues don't overflow
      best.count += count;
      if (team === 'blue') best.blueCount += count;
      else best.redCount += count;
      best.updatedAt = now;
      return Response.json({ room: best.room, team, existing: true });
    }

    const freshRoom = makeCode(mode === 'dogfight' ? 'DUEL' : 'PUB');
    this.registry.set(freshRoom, {
      room: freshRoom,
      mode,
      count,
      maxPlayers: maxCap,
      blueCount: count,
      redCount: 0,
      phase: mode === 'dogfight' ? 'waiting' : 'playing',
      updatedAt: now
    });
    return Response.json({ room: freshRoom, team: 'blue', existing: false });
  }

  async handleMatchUpdate(request) {
    try {
      const data = await request.json();
      if (!data?.room) return Response.json({ ok: false });
      if (data.count <= 0) {
        this.registry.delete(data.room);
      } else {
        this.registry.set(data.room, {
          room: data.room,
          mode: data.mode,
          count: Number(data.count) || 0,
          maxPlayers: Number(data.maxPlayers) || 12,
          blueCount: Number(data.blueCount) || 0,
          redCount: Number(data.redCount) || 0,
          phase: data.phase || 'playing',
          updatedAt: Date.now()
        });
      }
    } catch {}
    return Response.json({ ok: true });
  }

  broadcastPartyState() {
    this.broadcast({
      type: 'party_state',
      room: this.roomCode,
      region: this.region,
      hostId: this.hostId,
      phase: this.phase,
      partyConfig: this.partyConfig,
      players: this.serializePlayers()
    });
  }

  publicPlayer(p) {
    return {
      id: p.id,
      name: p.name,
      team: p.team,
      aircraft: p.aircraft,
      kills: p.kills || 0,
      deaths: p.deaths || 0,
      hp: p.hp,
      alive: p.alive,
      shield: p.shield,
      p: p.p,
      q: p.q
    };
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
