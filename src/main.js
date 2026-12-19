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

const $ = (id) => document.getElementById(id);
const panels = ['sp-panel', 'mp-panel', 'hangar-panel', 'settings-panel', 'results-panel'];
const showPanel = (id) => {
  panels.forEach(p => $(p).classList.add('hidden'));
  if (id) $(id).classList.remove('hidden');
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

const showMenu = () => {
  network.disconnect();
  engine.stopGame();
  clearMissileAlertUI();
  showPanel(null);
  $('hud').classList.add('hidden');
  $('mobile-controls').classList.add('hidden');
  $('game-canvas').classList.add('hidden');
  $('main-menu').classList.remove('hidden');
  updateBanner();
};

const updateBanner = () => {
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  $('selected-jet-banner').innerHTML = `Selected Jet: <b>${ac.name}</b> — ${ac.role}`;
  $('menu-spd').textContent = ac.maxSpeed;
  $('menu-trn').textContent = ac.turn;
  $('menu-hp').textContent = ac.hp;
  $('menu-msl').textContent = ac.missiles;
};
updateBanner();

// Mobile touch controls binding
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

// Navigation
$('btn-play-sp').onclick = () => showPanel('sp-panel');
$('btn-play-mp').onclick = () => { $('mp-name').value = callsign; showPanel('mp-panel'); };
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

// Lock-On UI Marker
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
  $('hud-wave').textContent = s.wave;

  // Incoming missile warning & smart flare button highlight
  const alertEl = $('missile-alert');
  const vigEl = $('missile-vignette');
  const flrBtn = document.querySelector('.mbtn[data-key="KeyX"]');
  if (s.incomingMissile) {
    alertEl.classList.remove('hidden');
    vigEl.classList.remove('hidden');
    const flareHint = s.canFlare ? 'PRESS X (FLARES)' : (s.flares > 0 ? 'FLARES RECHARGING' : 'NO FLARES — EVADE!');
    alertEl.textContent = `⚠ MISSILE INCOMING — ${s.incomingDist}m · ${flareHint}`;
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
  const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60);
  $('hud-timer').textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;

  if (s.leaderboard) {
    $('hud-leaderboard').classList.remove('hidden');
    $('hud-leaderboard').innerHTML = `<b>LEADERBOARD</b><br/>` +
      s.leaderboard.map((p, i) => `${i + 1}. <span class="${p.team}">${p.name}</span> — ${p.kills}K`).join('<br/>');
  }
};
engine.onKillFeed = (txt) => { $('hud-killfeed').textContent = txt; };
engine.onMatchEnd = () => finishMatch();

function finishMatch() {
  network.disconnect();
  engine.stopGame();
  clearMissileAlertUI();
  $('hud').classList.add('hidden');
  $('mobile-controls').classList.add('hidden');
  const won = engine.scores.blue >= engine.scores.red;
  $('res-title').textContent = won ? 'Victory!' : 'Match Complete';
  $('res-details').innerHTML = `Kills: ${engine.kills}<br/>Deaths: ${engine.deaths}<br/>Blue ${engine.scores.blue} — Red ${engine.scores.red}`;
  showPanel('results-panel');
}
$('btn-pause').onclick = () => showMenu();
$('btn-res-menu').onclick = () => showMenu();

const enterMatchUI = () => {
  clearMissileAlertUI();
  showPanel(null);
  $('main-menu').classList.add('hidden');
  $('game-canvas').classList.remove('hidden');
  $('hud').classList.remove('hidden');
  if (showTouch) $('mobile-controls').classList.remove('hidden');
};

$('btn-sp-launch').onclick = () => {
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  enterMatchUI();
  $('hud-objective').textContent = `${$('sp-mode').value.replace('_', ' ').toUpperCase()} — Outer Green Rings Resupply`;
  engine.startMatch({
    aircraftSpec: ac, livery: selectedLivery, mapKey: $('sp-map').value,
    spMode: $('sp-mode').value, difficulty: $('sp-diff').value,
    isMultiplayer: false, network: null, team: 'blue', callsign
  });
};

const randomRoomCode = () => `SKY-${Math.floor(100 + Math.random() * 899)}`;

const network = new NetworkClient({
  onStatus: (s) => { $('mp-status').textContent = s; },
  onWelcome: (msg) => {
    msg.players.forEach(p => { if (p.id !== msg.id) engine.syncRemotePlayer(p); });
    const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
    enterMatchUI();
    engine.startMatch({
      aircraftSpec: ac, livery: selectedLivery, mapKey: 'mountain',
      spMode: 'dogfight', difficulty: 'medium', isMultiplayer: true,
      network, team: $('mp-team').value, callsign, queueIndex: msg.queueIndex || 0
    });
  },
  onMessage: (msg) => {
    if (msg.type === 'state') engine.syncRemotePlayer(msg);
    else if (msg.type === 'join') engine.syncRemotePlayer(msg.player);
    else if (msg.type === 'leave') engine.removeRemotePlayer(msg.id);
    else if (msg.type === 'kill') {
      engine.scores = msg.scores;
      if (msg.players) msg.players.forEach(p => { if (p.id !== network.playerId) engine.syncRemotePlayer(p); });
      $('hud-killfeed').textContent = `${msg.killer} downed ${msg.victim}`;
    } else if (msg.type === 'round_reset') {
      engine.scores = msg.scores;
      engine.matchTime = 300;
      engine.respawnOnRunway(engine.player, 0);
      $('hud-killfeed').textContent = 'NEW 5-MIN ROUND! Leaderboard reset — lining up on runway!';
    }
  },
  onDisconnect: () => { $('mp-status').textContent = 'Disconnected (or room full: 12/12 max)'; }
});

$('btn-mp-join').onclick = () => {
  callsign = $('mp-name').value.trim() || 'Pilot';
  localStorage.setItem('skybreak_callsign', callsign);
  const region = $('mp-region').value;
  const room = ($('mp-room').value.trim() || randomRoomCode()).toUpperCase();
  $('mp-room').value = room;
  $('hud-objective').textContent = `[${region}] ROOM: ${room} (Share with friends!)`;

  const url = `${MULTIPLAYER_SERVER_URL}`;
  network.connect(url, `${region}-${room}`, callsign, $('mp-team').value, selectedAircraftId);
};
