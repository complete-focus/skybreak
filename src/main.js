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

const $ = (id) => document.getElementById(id);
const panels = ['sp-panel', 'mp-panel', 'hangar-panel', 'settings-panel', 'results-panel'];
const showPanel = (id) => {
  panels.forEach(p => $(p).classList.add('hidden'));
  if (id) $(id).classList.remove('hidden');
};

const showMenu = () => {
  showPanel(null);
  $('hud').classList.add('hidden');
  $('game-canvas').classList.add('hidden');
  $('main-menu').classList.remove('hidden');
  engine.mode = 'menu';
  updateBanner();
};

const updateBanner = () => {
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  $('selected-jet-banner').innerHTML = `Selected Jet: <b>${ac.name}</b> — ${ac.role}`;
};
updateBanner();

// Navigation
$('btn-play-sp').onclick = () => { audio.init(); showPanel('sp-panel'); };
$('btn-play-mp').onclick = () => { audio.init(); $('mp-name').value = callsign; showPanel('mp-panel'); };
$('btn-hangar').onclick = () => {
  audio.init();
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

// Hangar (all 10 unlocked)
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
    <b>${ac.name}</b> — ${ac.role}<br/>
    <i>${ac.desc}</i><br/>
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

// HUD Updates + Leaderboard
engine.onHudUpdate = (s) => {
  $('hud-speed').textContent = s.speed;
  $('hud-alt').textContent = s.alt;
  $('hud-hdg').textContent = String(s.hdg).padStart(3, '0');
  $('hud-thr').textContent = s.thr;
  $('hud-hp').textContent = s.hp;
  $('hud-ammo').textContent = s.ammo;
  $('hud-missiles').textContent = s.missiles;
  $('hud-blue').textContent = s.scores.blue;
  $('hud-red').textContent = s.scores.red;
  $('hud-wave').textContent = s.wave;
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
  $('hud').classList.add('hidden');
  const won = engine.scores.blue >= engine.scores.red;
  $('res-title').textContent = won ? 'Victory!' : 'Match Complete';
  $('res-details').innerHTML = `Kills: ${engine.kills}<br/>Deaths: ${engine.deaths}<br/>Blue ${engine.scores.blue} — Red ${engine.scores.red}`;
  showPanel('results-panel');
}

$('btn-pause').onclick = () => finishMatch();
$('btn-res-menu').onclick = () => showMenu();

// Singleplayer Launch
$('btn-sp-launch').onclick = () => {
  const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
  showPanel(null);
  $('main-menu').classList.add('hidden');
  $('game-canvas').classList.remove('hidden');
  $('hud').classList.remove('hidden');
  $('hud-objective').textContent = `${$('sp-mode').value.replace('_', ' ').toUpperCase()} — Fly through GREEN RINGS to resupply!`;
  engine.startMatch({
    aircraftSpec: ac,
    livery: selectedLivery,
    mapKey: $('sp-map').value,
    spMode: $('sp-mode').value,
    difficulty: $('sp-diff').value,
    isMultiplayer: false,
    network: null,
    team: 'blue',
    callsign
  });
};

// Auto-generate room code
const randomRoomCode = () => `SKY-${Math.floor(100 + Math.random() * 899)}`;

const network = new NetworkClient({
  onStatus: (s) => { $('mp-status').textContent = s; },
  onWelcome: (msg) => {
    msg.players.forEach(p => { if (p.id !== msg.id) engine.syncRemotePlayer(p); });
    const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
    showPanel(null);
    $('main-menu').classList.add('hidden');
    $('game-canvas').classList.remove('hidden');
    $('hud').classList.remove('hidden');
    engine.startMatch({
      aircraftSpec: ac,
      livery: selectedLivery,
      mapKey: 'mountain',
      spMode: 'dogfight',
      difficulty: 'medium',
      isMultiplayer: true,
      network,
      team: $('mp-team').value,
      callsign
    });
  },
  onMessage: (msg) => {
    if (msg.type === 'state') engine.syncRemotePlayer(msg);
    else if (msg.type === 'join') engine.syncRemotePlayer(msg.player);
    else if (msg.type === 'leave') engine.removeRemotePlayer(msg.id);
    else if (msg.type === 'kill') {
      engine.scores = msg.scores;
      $('hud-killfeed').textContent = `${msg.killer} downed ${msg.victim}`;
    }
  },
  onDisconnect: () => {
    $('mp-status').textContent = 'Disconnected (or server full: 12/12 max)';
  }
});

$('btn-mp-join').onclick = () => {
  callsign = $('mp-name').value.trim() || 'Pilot';
  localStorage.setItem('skybreak_callsign', callsign);
  const room = ($('mp-room').value.trim() || randomRoomCode()).toUpperCase();
  $('mp-room').value = room;
  $('hud-objective').textContent = `ONLINE ROOM: ${room} (Share with friends!)`;

  if (!MULTIPLAYER_SERVER_URL) {
    // Seamless AI-filled online room fallback until server URL is configured
    const ac = AIRCRAFT.find(a => a.id === selectedAircraftId) || AIRCRAFT[0];
    showPanel(null);
    $('main-menu').classList.add('hidden');
    $('game-canvas').classList.remove('hidden');
    $('hud').classList.remove('hidden');
    engine.startMatch({
      aircraftSpec: ac,
      livery: selectedLivery,
      mapKey: 'mountain',
      spMode: 'air_superiority',
      difficulty: 'medium',
      isMultiplayer: false,
      network: null,
      team: $('mp-team').value,
      callsign
    });
    return;
  }

  network.connect(MULTIPLAYER_SERVER_URL, room, callsign, $('mp-team').value, selectedAircraftId);
};
