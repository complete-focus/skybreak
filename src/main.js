import { AIRCRAFT, LIVERIES } from './config/aircraft.js';
import { Progression } from './core/progression.js';
import { AudioEngine } from './core/audio.js';
import { GameEngine } from './game/engine.js';
import { NetworkClient } from './game/network.js';

const progression = new Progression();
const audio = new AudioEngine();
const engine = new GameEngine(
  document.getElementById('game-canvas'),
  document.getElementById('radar-canvas'),
  audio
);

const $ = (id) => document.getElementById(id);
const panels = ['sp-panel', 'mp-panel', 'hangar-panel', 'progression-panel', 'settings-panel', 'results-panel'];
const showPanel = (id) => {
  panels.forEach(p => $(p).classList.add('hidden'));
  if (id) $(id).classList.remove('hidden');
};

const updateBadge = () => {
  const ac = AIRCRAFT.find(a => a.id === progression.data.selectedAircraft) || AIRCRAFT[0];
  $('player-badge').textContent = `${progression.data.callsign} · LVL ${progression.data.level} · ${progression.data.credits} CR · ${ac.name}`;
};
updateBadge();

// Navigation
$('btn-play-sp').onclick = () => { audio.init(); showPanel('sp-panel'); };
$('btn-play-mp').onclick = () => { audio.init(); $('mp-name').value = progression.data.callsign; showPanel('mp-panel'); };
$('btn-hangar').onclick = () => { audio.init(); renderHangar(); showPanel('hangar-panel'); };
$('btn-progression').onclick = () => { renderProgression(); showPanel('progression-panel'); };
$('btn-settings').onclick = () => showPanel('settings-panel');
document.querySelectorAll('.close-panel').forEach(b => b.onclick = () => { showPanel(null); $('main-menu').classList.remove('hidden'); });

// Settings
$('set-graphics').onchange = (e) => engine.setQuality(e.target.value);
$('set-arcade').onchange = (e) => { engine.arcade = e.target.checked; };
$('set-vol').oninput = (e) => audio.setVolume(parseFloat(e.target.value));

// Hangar
let previewId = progression.data.selectedAircraft;
let previewLivery = progression.data.selectedLivery;

function renderHangar() {
  const list = $('aircraft-list');
  list.innerHTML = '';
  AIRCRAFT.forEach(ac => {
    const locked = progression.data.level < ac.unlockLevel;
    const div = document.createElement('div');
    div.className = `ac-item ${ac.id === previewId ? 'selected' : ''} ${locked ? 'locked' : ''}`;
    div.innerHTML = `<span>${ac.name} (${ac.category})</span><span>${locked ? 'LVL ' + ac.unlockLevel : ac.rating}</span>`;
    div.onclick = () => {
      previewId = ac.id;
      engine.showShowcaseJet(ac, previewLivery);
      renderHangar();
    };
    list.appendChild(div);
  });

  const ac = AIRCRAFT.find(a => a.id === previewId) || AIRCRAFT[0];
  $('aircraft-stats').innerHTML = `
    <b>${ac.name}</b> — ${ac.category}<br/>
    Speed: ${ac.maxSpeed} · Accel: ${ac.accel} · Turn: ${ac.turn}<br/>
    Durability: ${ac.hp} · Ammo: ${ac.ammo} · Missiles: ${ac.missiles}
  `;

  const livSel = $('hangar-livery');
  if (livSel.options.length === 0) {
    Object.entries(LIVERIES).forEach(([k, v]) => livSel.add(new Option(v.name, k)));
  }
  livSel.value = previewLivery;
  livSel.onchange = () => {
    previewLivery = livSel.value;
    engine.showShowcaseJet(ac, previewLivery);
  };
}

$('btn-select-aircraft').onclick = () => {
  const ac = AIRCRAFT.find(a => a.id === previewId);
  if (ac && progression.data.level >= ac.unlockLevel) {
    progression.data.selectedAircraft = ac.id;
    progression.data.selectedLivery = previewLivery;
    progression.save();
    updateBadge();
    showPanel(null);
  }
};

function renderProgression() {
  const d = progression.data;
  $('progression-content').innerHTML = `
    <b>Level ${d.level}</b> (${d.xp} XP) · Credits: ${d.credits}<br/>
    Matches: ${d.matches} · Wins: ${d.wins} · Kills: ${d.kills}<br/>
    <hr style="border-color:rgba(255,255,255,0.1);margin:8px 0"/>
    ${d.history.map(h => `${h.date} — ${h.mode} (${h.kills}K) ${h.won ? 'WIN' : 'END'}`).join('<br/>') || 'No matches played yet.'}
  `;
}

// HUD callbacks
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
  const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60);
  $('hud-timer').textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};
engine.onKillFeed = (txt) => { $('hud-killfeed').textContent = txt; };
engine.onMatchEnd = () => finishMatch();

function finishMatch() {
  network.disconnect();
  $('hud').classList.add('hidden');
  const won = engine.scores.blue >= engine.scores.red;
  const ac = AIRCRAFT.find(a => a.id === progression.data.selectedAircraft) || AIRCRAFT[0];
  const reward = progression.addMatchResult({ won, kills: engine.kills, deaths: engine.deaths, mode: engine.isMultiplayer ? 'Multiplayer' : engine.spMode, aircraft: ac.name });
  $('res-title').textContent = won ? 'Victory!' : 'Match Complete';
  $('res-details').innerHTML = `Kills: ${engine.kills}<br/>XP Earned: +${reward.xpGain}<br/>Credits Earned: +${reward.creditGain}<br/>Level: ${reward.level}`;
  showPanel('results-panel');
  updateBadge();
}

$('btn-pause').onclick = () => finishMatch();
$('btn-res-menu').onclick = () => { showPanel(null); $('main-menu').classList.remove('hidden'); };

// Launch Singleplayer
$('btn-sp-launch').onclick = () => {
  const ac = AIRCRAFT.find(a => a.id === progression.data.selectedAircraft) || AIRCRAFT[0];
  showPanel(null);
  $('main-menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('hud-objective').textContent = `MODE: ${$('sp-mode').value.replace('_', ' ').toUpperCase()}`;
  engine.startMatch({
    aircraftSpec: ac,
    livery: progression.data.selectedLivery,
    mapKey: $('sp-map').value,
    weather: $('sp-weather').value,
    spMode: $('sp-mode').value,
    difficulty: $('sp-diff').value,
    isMultiplayer: false,
    network: null,
    team: 'blue'
  });
};

// Auto-generate a short room code like SKY-482
const randomRoomCode = () => `SKY-${Math.floor(100 + Math.random() * 899)}`;

// Online Multiplayer
const network = new NetworkClient({
  onStatus: (s) => { $('mp-status').textContent = s; },
  onWelcome: (msg) => {
    $('btn-mp-leave').classList.remove('hidden');
    msg.players.forEach(p => { if (p.id !== msg.id) engine.syncRemotePlayer(p); });
    const ac = AIRCRAFT.find(a => a.id === progression.data.selectedAircraft) || AIRCRAFT[0];
    showPanel(null);
    $('main-menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    engine.startMatch({
      aircraftSpec: ac,
      livery: progression.data.selectedLivery,
      mapKey: $('mp-map').value,
      weather: 'clear',
      spMode: 'multiplayer',
      difficulty: 'medium',
      isMultiplayer: true,
      network,
      team: $('mp-team').value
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
    $('mp-status').textContent = 'Disconnected';
    $('btn-mp-leave').classList.add('hidden');
  }
});

$('btn-mp-join').onclick = () => {
  const url = $('mp-server').value.trim();
  if (!url) { $('mp-status').textContent = 'Paste your wss:// Worker URL once above.'; return; }
  const room = ($('mp-room').value.trim() || randomRoomCode()).toUpperCase();
  $('mp-room').value = room;
  progression.data.callsign = $('mp-name').value.trim() || 'Pilot';
  progression.save();
  $('hud-objective').textContent = `ONLINE ROOM CODE: ${room} (share with friends!)`;
  network.connect(url, room, progression.data.callsign, $('mp-team').value, progression.data.selectedAircraft);
};
$('btn-mp-leave').onclick = () => network.disconnect();
