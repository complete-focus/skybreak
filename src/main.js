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

let selectedAircraftId = AIRCRAFT[1]?.id || AIRCRAFT[0].id;
let selectedLivery = 'steel';
let callsign = localStorage.getItem('skybreak_callsign') || 'Pilot';
let showTouch = 'ontouchstart' in window;
let invertPitch = localStorage.getItem('skybreak_invert_pitch') === '1';

// Party & connection state
let inParty = false;
let partyCode = '';
let partyHostId = null;
let partyMembers = [];
let partyConfig = { mode: 'dogfight', map: 'mountain', aiEnabled: false, aiDiff: 'medium' };
let resultsCountdownTimer = null;
let damageFlashTimer = null;
let prevScores = { blue: 0, red: 0 };
let activeRoomContext = null; // 'sp' | 'online' | 'party'
let pendingConnectionKind = null; // 'party' | 'online' | null
let partyMismatchError = false;

const $ = (id) => document.getElementById(id);
const escHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const panels = [
  'sp-panel',
  'mp-panel',
  'party-panel',
  'party-lobby-panel',
  'hangar-panel',
  'settings-panel',
  'results-panel'
];

const showPanel = (id) => {
  panels.forEach(p => $(p).classList.add('hidden'));
  if (id) {
    const el = $(id);
    el.classList.remove('hidden');
    // Restart panel entrance animation cleanly
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    audio.ensureContext();
    audio.playPanelOpen();
  }
};

// =========================================================
// AUDIO UNLOCK, MUSIC SYNC & UI BUTTON SFX
// =========================================================
const syncMusicButtons = () => {
  const label = audio.musicMuted ? 'MUSIC: OFF' : 'MUSIC: ON';
  const menuBtn = $('btn-music-toggle');
  const hudBtn = $('btn-hud-music');
  if (menuBtn) menuBtn.textContent = label;
  if (hudBtn) hudBtn.textContent = label;
};

const toggleMusic = () => {
  audio.ensureContext();
  const muted = audio.toggleMusicMute();
  syncMusicButtons();
  if (!muted) {
    if (engine.mode === 'playing') {
      audio.startGameMusic(engine.isMultiplayer && engine.mpMode === 'public' ? 'air_superiority' : engine.spMode);
    } else {
      audio.startMenuMusic();
    }
  }
};

const unlockAudio = () => {
  audio.ensureContext();
  if (engine.mode === 'menu' || engine.mode === 'hangar') {
    if (!audio.musicMuted) audio.startMenuMusic();
  } else if (engine.mode === 'playing' && !audio.musicMuted) {
    audio.startGameMusic(engine.isMultiplayer && engine.mpMode === 'public' ? 'air_superiority' : engine.spMode);
  }
  window.removeEventListener('pointerdown', unlockAudio);
  window.removeEventListener('keydown', unlockAudio);
};
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

$('btn-music-toggle').onclick = toggleMusic;
$('btn-hud-music').onclick = toggleMusic;

window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.code === 'KeyM' && !e.repeat) {
    toggleMusic();
  }
});

// Subtle hover / click sound feedback across interactive UI controls
document.addEventListener('pointerover', (e) => {
  const target = e.target.closest?.('.nav-item, .btn, .icon-btn, .team-chip, .ac-item');
  if (!target || target.disabled) return;
  if (e.relatedTarget && target.contains(e.relatedTarget)) return;
  audio.playHover();
});

document.addEventListener('click', (e) => {
  const target = e.target.closest?.('.nav-item, .btn, .icon-btn, .team-chip, .ac-item');
  if (!target || target.disabled) return;
  audio.ensureContext();
  audio.playClick();
});

// =========================================================
// VISUAL FX HELPERS (SCORE POP, KILLFEED, DAMAGE FLASH)
// =========================================================
const triggerScorePop = (el) => {
  if (!el) return;
  el.classList.remove('score-pop');
  void el.offsetWidth;
  el.classList.add('score-pop');
};

const showKillFeed = (txt) => {
  const el = $('hud-killfeed');
  if (!el) return;
  el.textContent = txt || '';
  if (txt) {
    el.classList.remove('killfeed-pop');
    void el.offsetWidth;
    el.classList.add('killfeed-pop');
  }
};

const triggerDamageFlash = () => {
  const vig = $('damage-vignette');
  if (!vig) return;
  if (damageFlashTimer) clearTimeout(damageFlashTimer);
  vig.classList.remove('hidden');
  vig.style.animation = 'none';
  void vig.offsetWidth;
  vig.style.animation = '';
  damageFlashTimer = setTimeout(() => {
    vig.classList.add('hidden');
    damageFlashTimer = null;
  }, 440);
};

const resetTargetBox = () => {
  const box = $('target-box');
  const label = $('target-label');
  if (box) {
    box.classList.add('hidden');
    box.classList.remove('locking', 'locked', 'out-of-range');
    box.style.setProperty('--lock-p', '0');
  }
  if (label) {
    label.textContent = '';
    label.style.top = '';
    label.style.background = '';
    label.style.color = '';
  }
};

const clearCombatOverlays = () => {
  if (damageFlashTimer) {
    clearTimeout(damageFlashTimer);
    damageFlashTimer = null;
  }
  resetTargetBox();
  $('damage-vignette')?.classList.add('hidden');
  $('hud-speedlines')?.classList.add('hidden');
  $('missile-alert')?.classList.add('hidden');
  $('missile-vignette')?.classList.add('hidden');
  const flrBtn = document.querySelector('.mbtn[data-key="KeyX"]');
  if (flrBtn) {
    flrBtn.classList.remove('flare-ready');
    flrBtn.classList.add('flare-standby');
  }
};

const setMarkersVisibility = (visible) => {
  const val = visible ? '' : 'hidden';
  const pm = $('plane-markers');
  const om = $('offscreen-markers');
  if (pm) pm.style.visibility = val;
  if (om) om.style.visibility = val;
};

const clearResultsTimer = () => {
  if (resultsCountdownTimer) {
    clearInterval(resultsCountdownTimer);
    resultsCountdownTimer = null;
  }
};

// =========================================================
// INVERT PITCH ACCESSIBILITY SETTING
// =========================================================
const syncPitchLabels = () => {
  engine.invertPitch = invertPitch;
  $('set-invert-pitch').checked = invertPitch;

  if (invertPitch) {
    $('menu-pitch-keys').textContent = 'W/S';
    $('menu-pitch-text').textContent = 'Pitch (Inv)';
    $('hud-pitch-keys').textContent = 'W/S';
    $('hud-pitch-text').textContent = 'Pitch (Inv)';
    $('pitch-mode-hint').textContent = 'Inverted: W pitches nose DOWN, S pitches nose UP.';
    $('mbtn-up').textContent = 'W ↓';
    $('mbtn-up').setAttribute('aria-label', 'W pitch down');
    $('mbtn-down').textContent = 'S ↑';
    $('mbtn-down').setAttribute('aria-label', 'S pitch up');
  } else {
    $('menu-pitch-keys').textContent = 'W/S';
    $('menu-pitch-text').textContent = 'Pitch';
    $('hud-pitch-keys').textContent = 'W/S';
    $('hud-pitch-text').textContent = 'Pitch';
    $('pitch-mode-hint').textContent = 'Standard: W pitches nose UP, S pitches nose DOWN.';
    $('mbtn-up').textContent = 'W';
    $('mbtn-up').setAttribute('aria-label', 'W pitch up');
    $('mbtn-down').textContent = 'S';
    $('mbtn-down').setAttribute('aria-label', 'S pitch down');
  }
};
syncPitchLabels();

// =========================================================
// MENU & BANNER
// =========================================================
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
  clearCombatOverlays();
  setMarkersVisibility(false);
  showPanel(null);
  $('hud').classList.add('hidden');
  $('mobile-controls').classList.add('hidden');
  $('game-canvas').classList.add('hidden');
  $('main-menu').classList.remove('hidden');
  updateBanner();
  syncMusicButtons();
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
    audio.ensureContext();
    engine.keys[code] = true;
    if (code === 'KeyX') engine.deployFlares();
  };
  const up = (e) => {
    e.preventDefault();
    engine.keys[code] = false;
  };
  btn.addEventListener('touchstart', down, { passive: false });
  btn.addEventListener('touchend', up, { passive: false });
  btn.addEventListener('touchcancel', up, { passive: false });
  btn.addEventListener('mousedown', down);
  btn.addEventListener('mouseup', up);
  btn.addEventListener('mouseleave', up);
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
  $('mp-status').textContent = '';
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
document.querySelectorAll('.close-panel').forEach(b => b.onclick = () => showMenu(inParty));

// Settings bindings
$('set-graphics').onchange = (e) => engine.setQuality(e.target.value);
$('set-arcade').onchange = (e) => { engine.arcade = e.target.checked; };
$('set-invert-pitch').onchange = (e) => {
  invertPitch = Boolean(e.target.checked);
  localStorage.setItem('skybreak_invert_pitch', invertPitch ? '1' : '0');
  syncPitchLabels();
};
$('set-vol').oninput = (e) => audio.setVolume(parseFloat(e.target.value));
$('set-music-vol').oninput = (e) => audio.setMusicVolume(parseFloat(e.target.value));

// Hangar
function renderHangar() {
  const list = $('aircraft-list');
  list.innerHTML = '';
  AIRCRAFT.forEach(ac => {
    const div = document.createElement('div');
    div.className = `ac-item ${ac.id === selectedAircraftId ? 'selected' : ''}`;
    div.innerHTML = `<span><b>${escHtml(ac.name)}</b></span><span>${escHtml(ac.role)}</span>`;
    div.onclick = () => {
      selectedAircraftId = ac.id;
      engine.showShowcaseJet(ac, selectedLivery);
      renderHangar();
    };
    list.appendChild(div);
  });
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  $('aircraft-stats').innerHTML = `
    <b>${escHtml(ac.name)}</b> — ${escHtml(ac.role)}<br/><i>${escHtml(ac.desc)}</i><br/>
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
$('btn-select-aircraft').onclick = () => showMenu(inParty);

// =========================================================
// ENGINE CALLBACKS
// =========================================================
engine.onDamage = () => triggerDamageFlash();
engine.onKillFeed = (txt) => showKillFeed(txt);

engine.onLockUpdate = (t) => {
  const box = $('target-box');
  const label = $('target-label');
  if (!box) return;

  if (!t || !Number.isFinite(t.sx) || !Number.isFinite(t.sy)) {
    resetTargetBox();
    return;
  }

  const p = Math.max(0, Math.min(1, Number(t.progress) || 0));
  const pct = Math.round(p * 100);
  const inRange = t.inRange !== undefined ? Boolean(t.inRange) : Boolean(t.locking || t.locked);
  const isLocked = Boolean(t.locked);
  const isLocking = Boolean(t.locking) || (inRange && !isLocked);

  box.classList.remove('hidden');
  box.style.left = '0px';
  box.style.top = '0px';
  // Prevent style.css lockPulse keyframes from overriding inline transform
  box.style.animation = 'none';
  box.style.transform = `translate3d(${t.sx.toFixed(1)}px, ${t.sy.toFixed(1)}px, 0) translate(-50%, -50%)`;

  box.classList.toggle('locked', isLocked);
  box.classList.toggle('locking', isLocking && !isLocked);
  box.classList.toggle('out-of-range', !inRange);
  box.style.setProperty('--lock-p', p.toFixed(3));

  if (label) {
    if (isLocked) {
      label.textContent = `LOCKED · ${t.dist}m`;
      label.style.top = '';
      label.style.background = '';
      label.style.color = '';
    } else if (isLocking) {
      label.textContent = `LOCKING ${pct}% · ${t.dist}m`;
      label.style.top = 'calc(100% + 12px)';
      label.style.background = 'rgba(12, 18, 29, 0.88)';
      label.style.color = '#fde68a';
    } else {
      label.textContent = `OUT OF RANGE ${t.dist}m`;
      label.style.top = '';
      label.style.background = '';
      label.style.color = '';
    }
  }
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

  const blueEl = $('hud-blue');
  const redEl = $('hud-red');
  if (s.scores.blue !== prevScores.blue) {
    prevScores.blue = s.scores.blue;
    blueEl.textContent = s.scores.blue;
    triggerScorePop(blueEl);
  } else {
    blueEl.textContent = s.scores.blue;
  }
  if (s.scores.red !== prevScores.red) {
    prevScores.red = s.scores.red;
    redEl.textContent = s.scores.red;
    triggerScorePop(redEl);
  } else {
    redEl.textContent = s.scores.red;
  }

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
  if (s.status) {
    st.classList.remove('hidden');
    st.textContent = s.status;
  } else {
    st.classList.add('hidden');
  }

  if (s.time === null) {
    $('hud-timer').textContent = '∞';
  } else {
    const m = Math.floor(s.time / 60);
    const sec = Math.floor(s.time % 60);
    $('hud-timer').textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  if (s.leaderboard && engine.spMode !== 'free_flight') {
    $('hud-leaderboard').classList.remove('hidden');
    $('hud-leaderboard').innerHTML = `<b>LEADERBOARD</b><br/>` +
      s.leaderboard.map((p, i) => `${i + 1}. <span class="${p.team}">${escHtml(p.name)}</span> — ${p.kills}K`).join('<br/>');
  } else {
    $('hud-leaderboard').classList.add('hidden');
  }
};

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
  clearCombatOverlays();
  setMarkersVisibility(false);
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
        <td><span class="${p.team}">${escHtml(p.name)}</span></td>
        <td>${escHtml(String(p.team || '').toUpperCase())}</td>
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
  clearCombatOverlays();
  setMarkersVisibility(true);
  prevScores = { blue: 0, red: 0 };
  showKillFeed('');
  showPanel(null);
  syncMusicButtons();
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

// =========================================================
// SINGLEPLAYER LAUNCH
// =========================================================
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
    aircraftSpec: ac,
    livery: selectedLivery,
    mapKey: $('sp-map').value,
    spMode,
    difficulty: $('sp-diff').value,
    isMultiplayer: false,
    aiEnabled: spMode !== 'free_flight',
    network: null,
    team: 'blue',
    callsign
  });
};

// =========================================================
// PARTY LOBBY
// =========================================================
function openPartyLobby() {
  activeRoomContext = null;
  pendingConnectionKind = null;
  clearResultsTimer();
  engine.stopGame();
  clearCombatOverlays();
  setMarkersVisibility(false);
  $('hud').classList.add('hidden');
  $('mobile-controls').classList.add('hidden');
  $('game-canvas').classList.add('hidden');
  $('main-menu').classList.remove('hidden');
  renderPartyLobby();
  showPanel('party-lobby-panel');
  syncMusicButtons();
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
    const labelWrap = document.createElement('span');
    const nameEl = document.createElement('b');
    nameEl.textContent = p.name;
    labelWrap.appendChild(nameEl);
    if (p.id === partyHostId) {
      labelWrap.appendChild(document.createTextNode(' (HOST)'));
    }
    row.appendChild(labelWrap);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `team-chip ${p.team}`;
    btn.textContent = String(p.team || 'blue').toUpperCase();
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

// =========================================================
// SHARED WEBSOCKET CLIENT
// =========================================================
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
    prevScores = { ...engine.scores };
    (msg.players || []).forEach(p => { if (p.id !== msg.id) engine.syncRemotePlayer(p); });

    if (msg.mode === 'dogfight' && msg.phase === 'waiting') {
      showKillFeed('Waiting for 2nd pilot to join room...');
    }
  },
  onMessage: (msg) => {
    if (msg.type === 'state') {
      engine.syncRemotePlayer(msg);
    } else if (msg.type === 'missile_fire') {
      engine.syncIncomingMissile(msg);
    } else if (msg.type === 'missile_end') {
      engine.removeIncomingMissile(msg);
    } else if (msg.type === 'flare_deploy') {
      engine.handleRemoteFlare(msg);
    } else if (msg.type === 'join') {
      if (inParty && activeRoomContext !== 'party') {
        if (!partyMembers.some(m => m.id === msg.player.id)) partyMembers.push(msg.player);
        partyHostId = msg.hostId || partyHostId;
        renderPartyLobby();
      } else {
        engine.syncRemotePlayer(msg.player);
        showKillFeed(`${msg.player.name} joined the airspace`);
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
      if (Array.isArray(msg.players)) {
        msg.players.forEach(p => {
          if (p.id === network.playerId) {
            if (typeof p.kills === 'number') engine.kills = p.kills;
            if (typeof p.deaths === 'number') engine.deaths = p.deaths;
          } else {
            engine.syncRemotePlayer(p);
          }
        });
      }
      showKillFeed(`${msg.killer} downed ${msg.victim}`);
    } else if (msg.type === 'waiting_opponent') {
      showKillFeed('Opponent left — waiting for challenger...');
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
      engine.kills = 0;
      engine.deaths = 0;
      if (Array.isArray(msg.players)) {
        msg.players.forEach(p => { if (p.id !== network.playerId) engine.syncRemotePlayer(p); });
      }
      const me = msg.players?.find(p => p.id === network.playerId);
      engine.resetRoundPositions(me?.queueIndex || 0, msg.roundEndsAt || 0);
      showKillFeed('NEW ROUND — Auto takeoff engaged!');
    }
  },
  onDisconnect: () => {
    $('mp-status').textContent = 'Disconnected (or room full)';
    if (partyMismatchError) {
      partyMismatchError = false;
      return;
    }
    $('party-entry-status').textContent = 'Party connection lost.';
    if (inParty) $('party-lobby-status').textContent = 'Party connection lost.';
  }
});

// =========================================================
// PARTY HOST / JOIN & ONLINE MATCHMAKING
// =========================================================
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
  if (!code) {
    $('party-entry-status').textContent = 'Enter a party code first.';
    return;
  }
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
