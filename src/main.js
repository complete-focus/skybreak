import { AIRCRAFT, LIVERIES } from './config/aircraft.js';
import { MULTIPLAYER_SERVER_URL } from './config/server.js';
import { AudioEngine } from './core/audio.js';
import { GameEngine } from './game/engine.js';
import { NetworkClient } from './game/network.js';

const audio = new AudioEngine();
const engine = new GameEngine(
  document.getElementById('game-canvas'),
  document.getElementById('radar-canvas'),
  audio
);

let selectedAircraftId = AIRCRAFT[1].id;
let selectedLivery = 'steel';
let callsign = localStorage.getItem('skybreak_callsign') || 'Pilot';
let showTouch = 'ontouchstart' in window;

// Party state
let inParty = false;
let partyCode = '';
let partyHostId = null;
let partyMembers = [];
let partyConfig = { mode: 'dogfight', map: 'mountain', aiEnabled: false, aiDiff: 'medium' };
let resultsCountdownTimer = null;
let activeRoomContext = null; // 'sp' | 'online' | 'party'
let pendingConnectionKind = null; // 'party' | 'online' | null
let partyMismatchError = false;

const $ = (id) => document.getElementById(id);
const panels = ['sp-panel', 'mp-panel', 'party-panel', 'party-lobby-panel', 'hangar-panel', 'settings-panel', 'results-panel'];
const showPanel = (id) => {
  panels.forEach(p => $(p).classList.add('hidden'));
  if (id) $(id).classList.remove('hidden');
};

// Unlock UI music on first user gesture
const unlockMusic = () => {
  if (engine.mode === 'menu' || engine.mode === 'hangar') audio.startMenuMusic();
  window.removeEventListener('pointerdown', unlockMusic);
  window.removeEventListener('keydown', unlockMusic);
};
window.addEventListener('pointerdown', unlockMusic);
window.addEventListener('keydown', unlockMusic);

$('btn-music-toggle').onclick = () => {
  audio.ensureContext();
  const muted = audio.toggleMusicMute();
  $('btn-music-toggle').textContent = muted ? 'MUSIC: OFF' : 'MUSIC: ON';
  if (!muted && (engine.mode === 'menu' || engine.mode === 'hangar')) audio.startMenuMusic();
};

const clearMissileAlertUI = () => {
  $('missile-alert').classList.add('hidden');
  $('missile-vignette').classList.add('hidden');
  const flrBtn = document.querySelector('.mbtn[data-key="KeyX"]');
  if (flrBtn) {
    flrBtn.classList.remove('flare-ready');
    flrBtn.classList.add('flare-standby');
  }
};

const clearResultsTimer = () => {
  if (resultsCountdownTimer) {
    clearInterval(resultsCountdownTimer);
    resultsCountdownTimer = null;
  }
};

const showMenu = (keepParty = false) => {
  clearResultsTimer();
  if (!keepParty) {
    network.disconnect();
    inParty = false;
    partyCode = '';
    partyHostId = null;
    partyMembers = [];
  }
  activeRoomContext = null;
  pendingConnectionKind = null;
  partyMismatchError = false;
  engine.stopGame();
  clearMissileAlertUI();
  showPanel(null);
  $('hud').classList.add('hidden');
  $('mobile-controls').classList.add('hidden');
  $('game-canvas').classList.add('hidden');
  $('main-menu').classList.remove('hidden');
  updateBanner();
  if (!audio.musicMuted) audio.startMenuMusic();
};

const updateBanner = () => {
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  $('menu-jet-name').textContent = ac.name;
  $('menu-role').textContent = ac.role.toUpperCase();
  $('menu-spd').textContent = ac.maxSpeed;
  $('menu-trn').textContent = ac.turn;
  $('menu-hp').textContent = ac.hp;
  $('menu-msl').textContent = ac.missiles;

  $('bar-spd').style.width = `${Math.min(100, Math.round((ac.maxSpeed / 360) * 100))}%`;
  $('bar-trn').style.width = `${Math.min(100, Math.round((ac.turn / 2.8) * 100))}%`;
  $('bar-hp').style.width = `${Math.min(100, Math.round((ac.hp / 220) * 100))}%`;
  $('bar-msl').style.width = `${Math.min(100, Math.round((ac.missiles / 10) * 100))}%`;
};
updateBanner();

// Mobile touch controls
$('set-touch').checked = showTouch;
$('set-touch').onchange = (e) => { showTouch = e.target.checked; };
document.querySelectorAll('.mbtn').forEach(btn => {
  const code = btn.dataset.key;
  const down = (e) => {
    e.preventDefault();
    engine.keys[code] = true;
    if (code === 'KeyX') engine.deployFlares();
  };
  const up = (e) => { e.preventDefault(); engine.keys[code] = false; };
  btn.addEventListener('touchstart', down, { passive: false });
  btn.addEventListener('touchend', up, { passive: false });
  btn.addEventListener('mousedown', down);
  btn.addEventListener('mouseup', up);
});

// Singleplayer mode descriptions
const spDescriptions = {
  dogfight: '1v1 aerial duel against a single rival ace. First to 3 kills wins.',
  air_superiority: '3v3 team dogfight with friendly wingmen. First squadron to 15 kills or highest score wins.',
  survival: 'Solo against escalating waves of enemies. You have 3 lives.',
  escort: 'Protect VIP-1 transport circling the valley for 3 minutes against red interceptors.',
  patrol: 'Fly through 5 sequential amber checkpoints while fighting off roving skirmishers.',
  free_flight: 'Peaceful open exploration with zero enemies and no match timer.'
};
$('sp-mode').onchange = (e) => {
  $('sp-mode-desc').textContent = spDescriptions[e.target.value] || '';
};

// Navigation
$('btn-play-sp').onclick = () => showPanel('sp-panel');
$('btn-play-mp').onclick = () => {
  $('mp-name').value = callsign;
  toggleMpTeamSelect();
  showPanel('mp-panel');
};
$('mp-mode').onchange = toggleMpTeamSelect;
function toggleMpTeamSelect() {
  $('mp-team-wrap').style.opacity = $('mp-mode').value === 'dogfight' ? '0.45' : '1';
  $('mp-team').disabled = $('mp-mode').value === 'dogfight';
}

$('btn-party').onclick = () => {
  $('party-name').value = callsign;
  $('party-entry-status').textContent = '';
  showPanel('party-panel');
};

$('btn-hangar').onclick = () => {
  $('main-menu').classList.add('hidden');
  $('game-canvas').classList.remove('hidden');
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  engine.showShowcaseJet(ac, selectedLivery);
  renderHangar();
  showPanel('hangar-panel');
};
$('btn-settings').onclick = () => showPanel('settings-panel');
document.querySelectorAll('.close-panel').forEach(b => b.onclick = () => showMenu());

// Settings
$('set-graphics').onchange = (e) => engine.setQuality(e.target.value);
$('set-arcade').onchange = (e) => { engine.arcade = e.target.checked; };
$('set-vol').oninput = (e) => audio.setVolume(parseFloat(e.target.value));
$('set-music-vol').oninput = (e) => audio.setMusicVolume(parseFloat(e.target.value));

// Hangar
function renderHangar() {
  const list = $('aircraft-list');
  list.innerHTML = '';
  AIRCRAFT.forEach(ac => {
    const div = document.createElement('div');
    div.className = `ac-item ${ac.id === selectedAircraftId ? 'selected' : ''}`;
    div.innerHTML = `<span><b>${ac.name}</b></span><span>${ac.role}</span>`;
    div.onclick = () => {
      selectedAircraftId = ac.id;
      engine.showShowcaseJet(ac, selectedLivery);
      renderHangar();
    };
    list.appendChild(div);
  });
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  $('aircraft-stats').innerHTML = `
    <b>${ac.name}</b> — ${ac.role}<br/><i>${ac.desc}</i><br/>
    Speed: ${ac.maxSpeed} · Turn: ${ac.turn} · HP: ${ac.hp}<br/>
    Cannon: ${ac.ammo} · Missiles: ${ac.missiles}
  `;
  const livSel = $('hangar-livery');
  if (livSel.options.length === 0) {
    Object.entries(LIVERIES).forEach(([k, v]) => livSel.add(new Option(v.name, k)));
  }
  livSel.value = selectedLivery;
  livSel.onchange = () => {
    selectedLivery = livSel.value;
    engine.showShowcaseJet(ac, selectedLivery);
  };
}
$('btn-select-aircraft').onclick = () => showMenu();

// Lock-On marker
engine.onLockUpdate = (t) => {
  const box = $('target-box');
  if (!t) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  box.style.left = `${t.sx}px`;
  box.style.top = `${t.sy}px`;
  box.classList.toggle('out-of-range', !t.locked);
  $('target-label').textContent = t.locked ? `LOCKED ${t.dist}m` : `OUT OF RANGE ${t.dist}m`;
};

engine.onHudUpdate = (s) => {
  $('hud-speed').textContent = s.speed;
  $('hud-alt').textContent = s.alt;
  $('hud-hdg').textContent = String(s.hdg).padStart(3, '0');
  $('hud-thr').textContent = s.thr;
  $('hud-hp').textContent = s.hp;
  $('hud-ammo').textContent = s.ammo;
  $('hud-missiles').textContent = s.missiles;
  $('hud-flares').textContent = s.flares;
  $('hud-blue').textContent = s.scores.blue;
  $('hud-red').textContent = s.scores.red;
  $('hud-extra').textContent = s.extra || '';

  const alertEl = $('missile-alert');
  const vigEl = $('missile-vignette');
  const flrBtn = document.querySelector('.mbtn[data-key="KeyX"]');
  if (s.incomingMissile) {
    alertEl.classList.remove('hidden');
    vigEl.classList.remove('hidden');
    const flareHint = s.canFlare ? 'PRESS X (FLARES)' : (s.flares > 0 ? 'FLARES RECHARGING' : 'EVADE');
    alertEl.textContent = `MISSILE INCOMING — ${s.incomingDist}m · ${flareHint}`;
  } else {
    alertEl.classList.add('hidden');
    vigEl.classList.add('hidden');
  }
  if (flrBtn) {
    flrBtn.classList.toggle('flare-ready', Boolean(s.canFlare));
    flrBtn.classList.toggle('flare-standby', !s.canFlare);
  }

  const st = $('hud-status-banner');
  if (s.status) { st.classList.remove('hidden'); st.textContent = s.status; } else st.classList.add('hidden');

  if (s.time === null) {
    $('hud-timer').textContent = '∞';
  } else {
    const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60);
    $('hud-timer').textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  if (s.leaderboard && engine.spMode !== 'free_flight') {
    $('hud-leaderboard').classList.remove('hidden');
    $('hud-leaderboard').innerHTML = `<b>LEADERBOARD</b><br/>` +
      s.leaderboard.map((p, i) => `${i + 1}. <span class="${p.team}">${p.name}</span> — ${p.kills}K`).join('<br/>');
  } else {
    $('hud-leaderboard').classList.add('hidden');
  }
};
engine.onKillFeed = (txt) => { $('hud-killfeed').textContent = txt; };

// Singleplayer end handler
engine.onMatchEnd = (info = {}) => {
  showResultsPanel({
    title: info.title || 'Mission Complete',
    winner: info.winner || '',
    scores: engine.scores,
    leaderboard: null,
    summaryHtml: info.summary || `Kills: ${engine.kills} · Deaths: ${engine.deaths}`,
    resultsEndsAt: 0,
    isParty: false
  });
};

function showResultsPanel({ title, winner, scores, leaderboard, summaryHtml = '', resultsEndsAt = 0, isParty = false }) {
  clearResultsTimer();
  engine.roundOverFrozen = true;
  clearMissileAlertUI();
  $('hud').classList.add('hidden');
  $('mobile-controls').classList.add('hidden');
  $('main-menu').classList.add('hidden');
  $('res-title').textContent = title;
  $('res-score-line').textContent = `BLUE ${scores?.blue ?? 0} — ${scores?.red ?? 0} RED`;
  $('res-winner').textContent = winner || 'ROUND COMPLETE';

  if (Array.isArray(leaderboard) && leaderboard.length > 0) {
    const rows = leaderboard.map((p, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><span class="${p.team}">${p.name}</span></td>
        <td>${p.team.toUpperCase()}</td>
        <td><b>${p.kills || 0}</b></td>
        <td>${p.deaths || 0}</td>
      </tr>
    `).join('');
    $('res-details').innerHTML = `
      <table class="res-table">
        <thead><tr><th>#</th><th>PILOT</th><th>TEAM</th><th>KILLS</th><th>DEATHS</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  } else {
    $('res-details').innerHTML = summaryHtml;
  }

  $('btn-res-lobby').classList.toggle('hidden', !isParty);
  $('btn-res-menu').classList.remove('hidden');

  if (resultsEndsAt > Date.now()) {
    const tick = () => {
      const left = Math.max(0, Math.ceil((resultsEndsAt - Date.now()) / 1000));
      $('res-countdown').textContent = isParty
        ? `Returning to party lobby in ${left}s...`
        : `Next round launches from runway in ${left}s...`;
      if (left === 0) clearResultsTimer();
    };
    tick();
    resultsCountdownTimer = setInterval(tick, 400);
  } else {
    $('res-countdown').textContent = '';
  }
  showPanel('results-panel');
}

$('btn-pause').onclick = () => {
  if (activeRoomContext === 'party' && partyHostId === network.playerId) {
    network.sendEvent({ type: 'party_return_lobby' });
  } else {
    showMenu(false);
  }
};
$('btn-res-menu').onclick = () => showMenu(false);
$('btn-res-lobby').onclick = () => {
  if (partyHostId === network.playerId) network.sendEvent({ type: 'party_return_lobby' });
  else openPartyLobby();
};

const enterMatchUI = () => {
  clearResultsTimer();
  clearMissileAlertUI();
  showPanel(null);
  $('main-menu').classList.add('hidden');
  $('game-canvas').classList.remove('hidden');
  $('hud').classList.remove('hidden');
  if (showTouch) {
    $('mobile-controls').classList.remove('hidden');
    $('controls-hud').classList.add('hidden');
  } else {
    $('mobile-controls').classList.add('hidden');
    $('controls-hud').classList.remove('hidden');
  }
};

// SINGLEPLAYER LAUNCH
$('btn-sp-launch').onclick = () => {
  activeRoomContext = 'sp';
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  const spMode = $('sp-mode').value;
  enterMatchUI();

  const labelMap = {
    dogfight: 'DOGFIGHT 1v1 — First to 3 Kills',
    air_superiority: 'AIR SUPERIORITY 3v3 — First to 15',
    survival: 'SURVIVAL — Endless Waves (3 Lives)',
    escort: 'ESCORT — Protect VIP-1 for 3:00',
    patrol: 'PATROL — Clear 5 Amber Checkpoints',
    free_flight: 'FREE FLIGHT — Open Exploration'
  };
  $('hud-objective').textContent = labelMap[spMode] || '';

  engine.startMatch({
    aircraftSpec: ac, livery: selectedLivery, mapKey: $('sp-map').value,
    spMode, difficulty: $('sp-diff').value,
    isMultiplayer: false, aiEnabled: spMode !== 'free_flight',
    network: null, team: 'blue', callsign
  });
};

// PARTY LOBBY RENDER
function openPartyLobby() {
  activeRoomContext = null;
  pendingConnectionKind = null;
  clearResultsTimer();
  engine.stopGame();
  clearMissileAlertUI();
  $('hud').classList.add('hidden');
  $('mobile-controls').classList.add('hidden');
  $('game-canvas').classList.add('hidden');
  $('main-menu').classList.remove('hidden');
  renderPartyLobby();
  showPanel('party-lobby-panel');
  if (!audio.musicMuted) audio.startMenuMusic();
}

function renderPartyLobby() {
  const isHost = partyHostId === network.playerId;
  $('party-code-display').textContent = partyCode;
  $('party-host-tag').textContent = isHost ? 'YOU ARE HOST' : 'HOST CONTROLS';

  $('party-mode').value = partyConfig.mode;
  $('party-map').value = partyConfig.map;
  $('party-ai-toggle').checked = Boolean(partyConfig.aiEnabled);
  $('party-ai-diff').value = partyConfig.aiDiff || 'medium';

  [$('party-mode'), $('party-map'), $('party-ai-toggle'), $('party-ai-diff'), $('party-queue-region'), $('btn-party-queue'), $('btn-party-start')].forEach(el => {
    el.disabled = !isHost;
  });

  const list = $('party-members');
  list.innerHTML = '';
  partyMembers.forEach(p => {
    const row = document.createElement('div');
    row.className = 'member-row';
    const crown = p.id === partyHostId ? ' (HOST)' : '';
    row.innerHTML = `<span><b>${p.name}</b>${crown}</span>`;
    const btn = document.createElement('button');
    btn.className = `team-chip ${p.team}`;
    btn.textContent = p.team.toUpperCase();
    btn.disabled = !isHost;
    btn.title = isHost ? 'Click to switch team' : 'Only host can change teams';
    btn.onclick = () => {
      const nextTeam = p.team === 'blue' ? 'red' : 'blue';
      network.sendEvent({ type: 'party_set_team', targetId: p.id, team: nextTeam });
    };
    row.appendChild(btn);
    list.appendChild(row);
  });

  $('party-lobby-status').textContent = isHost
    ? `Share code ${partyCode} with friends. ${partyMembers.length}/12 in party.`
    : `Connected to ${partyCode}. Waiting for host to start or queue...`;
}

const syncHostPartySettings = () => {
  if (partyHostId !== network.playerId) return;
  network.sendEvent({
    type: 'party_update',
    mode: $('party-mode').value,
    map: $('party-map').value,
    aiEnabled: $('party-ai-toggle').checked,
    aiDiff: $('party-ai-diff').value
  });
};
[$('party-mode'), $('party-map'), $('party-ai-toggle'), $('party-ai-diff')].forEach(el => {
  el.addEventListener('change', syncHostPartySettings);
});

$('btn-party-start').onclick = () => network.sendEvent({ type: 'party_start' });
$('btn-party-leave').onclick = () => showMenu(false);

$('btn-party-queue').onclick = async () => {
  if (partyHostId !== network.playerId) return;
  const region = $('party-queue-region').value;
  const partySize = Math.max(1, partyMembers.length);
  $('party-lobby-status').textContent = `Finding ${region} room for ${partySize} squad members...`;
  try {
    const info = await NetworkClient.findRoom(region, 'public', partySize);
    network.sendEvent({
      type: 'party_queue_online',
      region: info.region,
      roomCode: info.roomCode,
      team: info.team,
      onlineMode: 'public'
    });
  } catch {
    $('party-lobby-status').textContent = 'Could not reach matchmaking server.';
  }
};

// SHARED WEBSOCKET CLIENT
const network = new NetworkClient({
  onStatus: (s) => {
    $('mp-status').textContent = s;
    $('party-entry-status').textContent = s;
  },
  onWelcome: (msg) => {
    const wasPartyRequest = pendingConnectionKind === 'party';
    pendingConnectionKind = null;

    if (msg.kind === 'party') {
      inParty = true;
      partyCode = msg.roomCode;
      partyHostId = msg.hostId;
      partyMembers = msg.players || [];
      partyConfig = msg.partyConfig || partyConfig;
      openPartyLobby();
      return;
    }

    if (wasPartyRequest) {
      partyMismatchError = true;
      network.disconnect();
      inParty = false;
      partyCode = '';
      partyHostId = null;
      partyMembers = [];
      showPanel('party-panel');
      $('party-entry-status').textContent =
        `Party lobby not returned by server (got kind="${msg.kind || 'missing'}"). Redeploy your Worker index.js.`;
      return;
    }

    // Online match (public or 1v1 dogfight)
    activeRoomContext = 'online';
    const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
    const modeLabel = msg.mode === 'dogfight' ? 'DOGFIGHT 1v1 — First to 3 Kills' : 'ONLINE PUBLIC — 5 Min Round';
    $('hud-objective').textContent = `[${msg.region}] ${msg.roomCode} · ${modeLabel}`;

    enterMatchUI();
    engine.startMatch({
      aircraftSpec: ac,
      livery: selectedLivery,
      mapKey: 'mountain',
      spMode: msg.mode === 'dogfight' ? 'dogfight' : 'air_superiority',
      difficulty: 'medium',
      isMultiplayer: true,
      mpMode: msg.mode,
      aiEnabled: false,
      network,
      team: msg.team || 'blue',
      callsign,
      queueIndex: msg.queueIndex || 0,
      roundEndsAt: msg.roundEndsAt || 0
    });
    engine.scores = msg.scores || { blue: 0, red: 0 };
    (msg.players || []).forEach(p => { if (p.id !== msg.id) engine.syncRemotePlayer(p); });

    if (msg.mode === 'dogfight' && msg.phase === 'waiting') {
      $('hud-killfeed').textContent = 'Waiting for 2nd pilot to join room...';
    }
  },
  onMessage: (msg) => {
    if (msg.type === 'state') {
      engine.syncRemotePlayer(msg);
    } else if (msg.type === 'join') {
      if (inParty && activeRoomContext !== 'party') {
        if (!partyMembers.some(m => m.id === msg.player.id)) partyMembers.push(msg.player);
        partyHostId = msg.hostId || partyHostId;
        renderPartyLobby();
      } else {
        engine.syncRemotePlayer(msg.player);
        $('hud-killfeed').textContent = `${msg.player.name} joined the airspace`;
      }
    } else if (msg.type === 'leave') {
      partyMembers = partyMembers.filter(m => m.id !== msg.id);
      if (msg.hostId) partyHostId = msg.hostId;
      if (inParty && activeRoomContext !== 'party') renderPartyLobby();
      engine.removeRemotePlayer(msg.id);
    } else if (msg.type === 'party_state') {
      partyHostId = msg.hostId;
      partyConfig = msg.partyConfig || partyConfig;
      partyMembers = msg.players || partyMembers;
      renderPartyLobby();
    } else if (msg.type === 'party_error') {
      $('party-lobby-status').textContent = msg.error;
    } else if (msg.type === 'party_match_start') {
      activeRoomContext = 'party';
      partyConfig = msg.partyConfig;
      partyMembers = msg.players || partyMembers;
      const me = partyMembers.find(m => m.id === network.playerId);
      const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
      $('hud-objective').textContent = `PARTY ${partyCode} · ${partyConfig.mode.replace('_', ' ').toUpperCase()}`;
      enterMatchUI();
      engine.startMatch({
        aircraftSpec: ac,
        livery: selectedLivery,
        mapKey: partyConfig.map || 'mountain',
        spMode: partyConfig.mode,
        difficulty: partyConfig.aiDiff || 'medium',
        isMultiplayer: true,
        mpMode: 'party',
        aiEnabled: Boolean(partyConfig.aiEnabled),
        network,
        team: me?.team || 'blue',
        callsign,
        queueIndex: me?.queueIndex || 0,
        roundEndsAt: msg.roundEndsAt || 0
      });
      partyMembers.forEach(p => { if (p.id !== network.playerId) engine.syncRemotePlayer(p); });
    } else if (msg.type === 'party_return_lobby') {
      partyHostId = msg.hostId || partyHostId;
      partyMembers = msg.players || partyMembers;
      partyConfig = msg.partyConfig || partyConfig;
      activeRoomContext = null;
      openPartyLobby();
    } else if (msg.type === 'party_transfer') {
      inParty = false;
      activeRoomContext = 'online';
      $('party-lobby-status').textContent = `Joining ${msg.region} room ${msg.roomCode}...`;
      network.disconnect();
      setTimeout(() => {
        pendingConnectionKind = 'online';
        network.connect({
          baseUrl: MULTIPLAYER_SERVER_URL,
          kind: 'online',
          region: msg.region,
          room: msg.roomCode,
          mode: msg.onlineMode || 'public',
          name: callsign,
          team: msg.team,
          aircraft: selectedAircraftId
        });
      }, 150);
    } else if (msg.type === 'hit') {
      engine.applyIncomingPvPHit(msg.dmg, msg.attackerId, msg.attackerName);
    } else if (msg.type === 'kill') {
      engine.scores = msg.scores || engine.scores;
      if (msg.players) msg.players.forEach(p => { if (p.id !== network.playerId) engine.syncRemotePlayer(p); });
      $('hud-killfeed').textContent = `${msg.killer} downed ${msg.victim}`;
    } else if (msg.type === 'waiting_opponent') {
      $('hud-killfeed').textContent = 'Opponent left — waiting for challenger...';
    } else if (msg.type === 'round_over') {
      showResultsPanel({
        title: 'Round Complete',
        winner: msg.winner,
        scores: msg.scores,
        leaderboard: msg.leaderboard,
        resultsEndsAt: msg.resultsEndsAt,
        isParty: activeRoomContext === 'party'
      });
    } else if (msg.type === 'round_reset') {
      enterMatchUI();
      if (msg.players) msg.players.forEach(p => { if (p.id !== network.playerId) engine.syncRemotePlayer(p); });
      const me = msg.players?.find(p => p.id === network.playerId);
      engine.resetRoundPositions(me?.queueIndex || 0, msg.roundEndsAt || 0);
      $('hud-killfeed').textContent = 'NEW ROUND — Staggered runway takeoff!';
    }
  },
  onDisconnect: () => {
    $('mp-status').textContent = 'Disconnected (or room full)';
    if (partyMismatchError) {
      partyMismatchError = false;
      return;
    }
    $('party-entry-status').textContent = 'Party connection lost.';
  }
});

// PARTY HOST / JOIN
const randomCode = (prefix) => `${prefix}-${Math.floor(100 + Math.random() * 899)}`;

$('btn-party-create').onclick = () => {
  callsign = $('party-name').value.trim() || 'Pilot';
  localStorage.setItem('skybreak_callsign', callsign);
  const code = randomCode('PRT');
  partyMismatchError = false;
  pendingConnectionKind = 'party';
  $('party-entry-status').textContent = 'Creating party lobby...';
  network.connect({
    baseUrl: MULTIPLAYER_SERVER_URL,
    kind: 'party',
    room: code,
    name: callsign,
    aircraft: selectedAircraftId
  });
};

$('btn-party-join').onclick = () => {
  callsign = $('party-name').value.trim() || 'Pilot';
  localStorage.setItem('skybreak_callsign', callsign);
  const code = $('party-code-input').value.trim().toUpperCase();
  if (!code) { $('party-entry-status').textContent = 'Enter a party code first.'; return; }
  partyMismatchError = false;
  pendingConnectionKind = 'party';
  $('party-entry-status').textContent = `Joining party ${code}...`;
  network.connect({
    baseUrl: MULTIPLAYER_SERVER_URL,
    kind: 'party',
    room: code,
    name: callsign,
    aircraft: selectedAircraftId
  });
};

// ONLINE JOIN (AUTO-MATCH OR CUSTOM CODE)
$('btn-mp-join').onclick = async () => {
  callsign = $('mp-name').value.trim() || 'Pilot';
  localStorage.setItem('skybreak_callsign', callsign);
  const mode = $('mp-mode').value;
  const region = $('mp-region').value;
  let room = $('mp-room').value.trim().toUpperCase();
  let team = mode === 'dogfight' ? '' : $('mp-team').value;

  if (!room) {
    $('mp-status').textContent = `Searching ${region} servers...`;
    try {
      const info = await NetworkClient.findRoom(region, mode, 1);
      room = info.roomCode;
      if (!team && info.team) team = info.team;
    } catch {
      room = mode === 'dogfight' ? 'DF-1' : 'PUB-1';
    }
  }

  partyMismatchError = false;
  pendingConnectionKind = 'online';
  network.connect({
    baseUrl: MULTIPLAYER_SERVER_URL,
    kind: 'online',
    region,
    room,
    mode,
    name: callsign,
    team,
    aircraft: selectedAircraftId
  });
};
