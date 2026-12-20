import * as THREE from 'three';
import { AIRCRAFT, LIVERIES } from '../config/aircraft.js';
import { MAPS } from '../config/maps.js';
import { buildFighterJet } from '../core/models.js';

const RUNWAY_LENGTH = 460;
const RUNWAY_WIDTH = 34;
const WATER_LEVEL = 4;
const WORLD_SIZE = 4400;

// Missile lock tuning: easier & stickier without feeling instant/free
const MISSILE_LOCK_RANGE = 1480;
const MISSILE_DETECT_RANGE = 2050;
const MISSILE_LOCK_ANGLE = Math.cos(THREE.MathUtils.degToRad(38)); // Acquire cone ±38°
const MISSILE_HOLD_ANGLE = Math.cos(THREE.MathUtils.degToRad(48)); // Maintain cone ±48°
const MISSILE_LOCK_TIME_EDGE = 0.58;   // Acquisition time at edge/long range
const MISSILE_LOCK_TIME_CENTER = 0.18; // Snappy acquisition dead-center
const MISSILE_LOCK_GRACE = 0.65;       // Seconds before lock drops on brief slip

const FLARE_DECOY_RANGE = 650;
const MAX_FLARES = 4;
const RING_REPAIR_FRAC = 0.30; // Restore 30% max HP per ring

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const ARROW_SVG = `<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true">
  <path d="M6 5 L24 14 L6 23 L11 14 Z" fill="currentColor" stroke="rgba(8,14,26,0.9)" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M2.5 9.5 L12.5 14 L2.5 18.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" opacity="0.7"/>
</svg>`;

function injectMarkerStyles() {
  if (document.getElementById('skybreak-marker-styles')) return;
  const style = document.createElement('style');
  style.id = 'skybreak-marker-styles';
  style.textContent = `
    #plane-markers,
    #offscreen-markers {
      position: fixed;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      z-index: 12;
    }

    #plane-markers .plane-marker {
      position: absolute !important;
      left: 0 !important;
      top: 0 !important;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 6px;
      border-radius: 4px;
      font: 600 10px/1.15 system-ui, -apple-system, 'Segoe UI', sans-serif;
      letter-spacing: 0.04em;
      white-space: nowrap;
      color: #f8fafc;
      background: rgba(9, 15, 28, 0.56);
      border: 1px solid rgba(255, 255, 255, 0.14);
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.75);
      transition: none !important;
      will-change: transform, opacity;
      pointer-events: none;
    }

    #plane-markers .plane-marker .pm-dot {
      width: 6px;
      height: 6px;
      transform: rotate(45deg);
      flex-shrink: 0;
      background: currentColor;
    }

    #plane-markers .plane-marker .pm-name {
      color: #f1f5f9;
    }

    #plane-markers .plane-marker .pm-dist {
      color: rgba(226, 232, 240, 0.76);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }

    #plane-markers .plane-marker.enemy,
    #plane-markers .plane-marker.red {
      color: #f87171;
      border-color: rgba(248, 113, 113, 0.35);
    }

    #plane-markers .plane-marker.ally,
    #plane-markers .plane-marker.blue {
      color: #38bdf8;
      border-color: rgba(56, 189, 248, 0.35);
    }

    #plane-markers .plane-marker.vip {
      color: #fbbf24;
      border-color: rgba(251, 191, 36, 0.55);
      background: rgba(24, 18, 8, 0.7);
    }

    #offscreen-markers .offscreen-arrow {
      position: absolute;
      left: 0;
      top: 0;
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: none !important;
      will-change: transform, opacity;
      pointer-events: none;
    }

    #offscreen-markers .offscreen-arrow .oa-rot {
      display: flex;
      align-items: center;
      justify-content: center;
      filter: drop-shadow(0 0 6px currentColor);
      will-change: transform;
    }

    #offscreen-markers .offscreen-arrow .oa-label {
      position: absolute;
      left: 50%;
      top: 50%;
      padding: 1px 5px;
      border-radius: 3px;
      font: 700 9.5px/1.15 system-ui, -apple-system, 'Segoe UI', sans-serif;
      letter-spacing: 0.03em;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      color: #f8fafc;
      background: rgba(9, 15, 28, 0.72);
      border: 1px solid currentColor;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
      will-change: transform;
    }

    #offscreen-markers .offscreen-arrow.enemy {
      color: #f87171;
    }

    #offscreen-markers .offscreen-arrow.ally {
      color: #38bdf8;
    }

    #offscreen-markers .offscreen-arrow.vip {
      color: #fbbf24;
    }

    #offscreen-markers .offscreen-arrow.behind .oa-rot {
      filter: drop-shadow(0 0 9px currentColor);
    }

    #target-box {
      transition: none !important;
      will-change: transform;
      --lock-p: 0;
    }

    #target-box.locking {
      border-color: #fbbf24 !important;
      border-style: dashed !important;
      box-shadow: 0 0 12px rgba(251, 191, 36, 0.45) !important;
    }

    #target-box.locking #target-label {
      color: #fde68a !important;
    }

    #target-box.locking::after {
      content: '';
      position: absolute;
      left: 0;
      bottom: -8px;
      width: 100%;
      height: 3px;
      background: linear-gradient(
        to right,
        #fbbf24 calc(var(--lock-p, 0) * 100%),
        rgba(255, 255, 255, 0.18) calc(var(--lock-p, 0) * 100%)
      );
      border-radius: 2px;
      pointer-events: none;
    }

    #target-box.locked {
      border-color: #ef4444 !important;
      border-style: solid !important;
      box-shadow: 0 0 16px rgba(239, 68, 68, 0.72) !important;
    }

    #target-box.locked #target-label {
      color: #fca5a5 !important;
    }
  `;
  document.head.appendChild(style);
}

function hash2(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

function toColor(value, fallback = 0x557799) {
  try {
    return new THREE.Color(value ?? fallback);
  } catch {
    return new THREE.Color(fallback);
  }
}

function createTerrainGrainTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 175 + Math.floor(Math.random() * 80);
    const s = 1 + Math.random() * 2.5;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  return tex;
}

function createRunwayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1024;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#252a32';
  ctx.fillRect(0, 0, 256, 1024);

  for (let i = 0; i < 5500; i++) {
    const v = 30 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.55)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 1024, 2, 3);
  }
  ctx.fillStyle = 'rgba(12,14,18,0.45)';
  ctx.fillRect(92, 60, 22, 904);
  ctx.fillRect(142, 60, 22, 904);

  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(12, 16, 8, 992);
  ctx.fillRect(236, 16, 8, 992);

  for (const yBase of [26, 938]) {
    for (let i = 0; i < 8; i++) {
      const x = 32 + i * 24;
      if (i === 3 || i === 4) continue;
      ctx.fillRect(x, yBase, 14, 58);
    }
  }

  ctx.fillStyle = '#fbbf24';
  for (let y = 110; y < 910; y += 56) {
    ctx.fillRect(123, y, 10, 32);
  }

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(58, 160, 30, 62);
  ctx.fillRect(168, 160, 30, 62);
  ctx.fillRect(58, 802, 30, 62);
  ctx.fillRect(168, 802, 30, 62);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  return tex;
}

function createWaterTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#144c72';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 14 + Math.random() * 38;
    const h = 2 + Math.random() * 3;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(130,210,255,0.16)' : 'rgba(6,34,58,0.22)';
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  return tex;
}

function createSkyDome(skyColor, fogColor, sunDir) {
  const geo = new THREE.SphereGeometry(3200, 36, 24);
  const topColor = skyColor.clone().multiplyScalar(0.55).lerp(new THREE.Color(0x0b2248), 0.45);
  const midColor = skyColor.clone();
  const horizonColor = fogColor.clone().lerp(new THREE.Color(0xffecd0), 0.25);

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: topColor },
      midColor: { value: midColor },
      horizonColor: { value: horizonColor },
      sunDir: { value: sunDir.clone().normalize() },
      sunColor: { value: new THREE.Color(0xfff1cc) }
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, topColor, smoothstep(0.24, 0.85, h));
        float below = smoothstep(0.0, -0.25, d.y);
        sky = mix(sky, horizonColor * 0.72, below);

        float sunAmt = max(dot(d, normalize(sunDir)), 0.0);
        sky += sunColor * pow(sunAmt, 10.0) * 0.26;
        sky += vec3(1.0, 0.96, 0.85) * pow(sunAmt, 220.0) * 1.15;

        gl_FragColor = vec4(sky, 1.0);
      }
    `
  });
  return new THREE.Mesh(geo, mat);
}

function buildFallbackJet(color = 0x94a3b8) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });

  const fuse = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 9.5), bodyMat);
  g.add(fuse);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.2, 8), darkMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -6.3;
  g.add(nose);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 2.8), bodyMat);
  wing.position.z = 0.6;
  g.add(wing);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 2.1), bodyMat);
  tail.position.set(0, 1.2, 3.7);
  g.add(tail);

  const ab = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 2.8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 0.85 })
  );
  ab.name = 'afterburner';
  ab.rotation.x = Math.PI / 2;
  ab.position.z = 6.0;
  g.add(ab);

  const gear = new THREE.Group();
  gear.name = 'gear';
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827 });
  for (const [gx, gz] of [[0, -2.8], [-1.3, 1.2], [1.3, 1.2]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 8), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(gx, -0.85, gz);
    gear.add(w);
  }
  g.add(gear);
  return g;
}

function safeBuildJet(spec, liveryKey) {
  try {
    const jet = buildFighterJet(spec, liveryKey);
    if (jet) return jet;
  } catch {}
  const fallbackColor = liveryKey === 'crimson' ? 0xc24141 : 0x8a99ad;
  return buildFallbackJet(fallbackColor);
}

export class GameEngine {
  constructor(canvas, radarCanvas, audio) {
    this.canvas = canvas;
    this.radarCanvas = radarCanvas;
    this.radarCtx = radarCanvas ? radarCanvas.getContext('2d') : null;
    this.audio = audio;

    injectMarkerStyles();

    // Public state read/written by main.js
    this.mode = 'menu'; // 'menu' | 'hangar' | 'playing'
    this.keys = {};
    this.arcade = true;
    this.invertPitch = false;
    this.quality = 'medium';
    this.scores = { blue: 0, red: 0 };
    this.kills = 0;
    this.deaths = 0;
    this.spMode = 'dogfight';
    this.roundOverFrozen = false;

    // Callbacks assigned by main.js
    this.onLockUpdate = null;
    this.onHudUpdate = null;
    this.onKillFeed = null;
    this.onMatchEnd = null;
    this.onDamage = null;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    if ('toneMapping' in this.renderer) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.1;
    }
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.5, 5200);
    this.clock = new THREE.Clock();
    this.rafId = null;

    // Shared geometries
    this.sphereGeo = new THREE.SphereGeometry(1, 8, 8);
    this.smokeGeo = new THREE.IcosahedronGeometry(1, 0);
    this.bulletGeo = new THREE.BoxGeometry(0.28, 0.28, 6.2);
    this.missileGeo = new THREE.CylinderGeometry(0.18, 0.22, 3.0, 6);
    this.missileGeo.rotateX(Math.PI / 2);
    this.flareGeo = new THREE.SphereGeometry(0.75, 6, 6);
    this.ringShockGeo = new THREE.TorusGeometry(1, 0.14, 8, 22);

    this.worldGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.scene.add(this.fxGroup);

    // Entities & FX
    this.player = null;
    this.playerAlive = true;
    this.playerHp = 100;
    this.playerMaxHp = 100;
    this.ammoBullets = 600;
    this.ammoMissiles = 6;
    this.flares = MAX_FLARES;
    this.flareCooldown = 0;
    this.gunCooldown = 0;
    this.missileCooldown = 0;
    this.respawnTimer = 0;
    this.lastAttackerId = null;
    this.lastAttackerName = '';

    // Progressive sticky lock-on state
    this.lockedTarget = null;
    this.lockTargetId = null;
    this.lockProgress = 0;
    this.lockGraceTimer = 0;
    this.prevLockedId = null;

    this.camMode = 0; // 0: chase, 1: close, 2: cockpit
    this.camShake = 0;
    this.camPosSmooth = new THREE.Vector3();
    this.camLookSmooth = new THREE.Vector3();

    // Auto takeoff state
    this.autoTakeoff = false;
    this.autoTakeoffTimer = 0;
    this.autoTakeoffHeading = 0;
    this.autoTakeoffGearDone = false;

    // Persistent DOM pools for smooth zero-stutter markers & off-screen arrows
    this.markerPool = new Map();
    this.arrowPool = new Map();
    this.markerContainer = null;
    this.arrowContainer = null;

    this.aiEntities = [];
    this.remotePlayers = new Map();
    this.bullets = [];
    this.missiles = [];
    this.flaresList = [];
    this.smokePuffs = [];
    this.explosions = [];
    this.clouds = [];
    this.runwayLights = [];
    this.radarDish = null;
    this.waterTex = null;
    this.checkpoints = [];
    this.checkpointIndex = 0;
    this.resupplyRings = [];
    this.vipEntity = null;

    this.missileSeq = 0;
    this.netSyncAccum = 0;
    this.hudAccum = 0;
    this.contrailAccum = 0;
    this.timeLeft = 300;
    this.roundEndsAt = 0;
    this.wave = 1;
    this.livesLeft = 3;
    this.mapKey = 'mountain';
    this.mapConfig = MAPS.mountain;
    this.difficulty = 'medium';
    this.isMultiplayer = false;
    this.mpMode = 'public';
    this.aiEnabled = true;
    this.network = null;
    this.team = 'blue';
    this.callsign = 'Pilot';
    this.showcaseJet = null;
    this.showcaseAngle = 0;
    this.statusText = '';
    this.statusTimer = 0;

    // Event bindings
    this._onResize = this._onResize.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._loop = this._loop.bind(this);

    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  _ensureMarkerContainers() {
    if (!this.markerContainer || !document.body.contains(this.markerContainer)) {
      this.markerContainer = document.getElementById('plane-markers');
      if (!this.markerContainer) {
        this.markerContainer = document.createElement('div');
        this.markerContainer.id = 'plane-markers';
        const hud = document.getElementById('hud') || document.body;
        hud.appendChild(this.markerContainer);
      }
    }
    if (!this.arrowContainer || !document.body.contains(this.arrowContainer)) {
      this.arrowContainer = document.getElementById('offscreen-markers');
      if (!this.arrowContainer) {
        this.arrowContainer = document.createElement('div');
        this.arrowContainer.id = 'offscreen-markers';
        this.markerContainer.insertAdjacentElement('afterend', this.arrowContainer);
      }
    }
  }

  _clearMarkerPools() {
    for (const entry of this.markerPool.values()) {
      entry.el.remove();
    }
    this.markerPool.clear();
    for (const entry of this.arrowPool.values()) {
      entry.el.remove();
    }
    this.arrowPool.clear();
    if (this.markerContainer) this.markerContainer.innerHTML = '';
    if (this.arrowContainer) this.arrowContainer.innerHTML = '';
  }

  _resetLockState() {
    this.lockedTarget = null;
    this.lockTargetId = null;
    this.lockProgress = 0;
    this.lockGraceTimer = 0;
    this.prevLockedId = null;
  }

  // =========================================================
  // SETTINGS & LIFECYCLE
  // =========================================================
  setQuality(q = 'medium') {
    this.quality = q;
    const dpr = q === 'high' ? Math.min(window.devicePixelRatio || 1, 2)
      : q === 'low' ? Math.min(window.devicePixelRatio || 1, 1)
      : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = q !== 'low';
    this._onResize();
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _onKeyDown(e) {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (this.mode === 'playing' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    const wasDown = Boolean(this.keys[e.code]);
    this.keys[e.code] = true;

    if (this.mode !== 'playing' || wasDown || this.roundOverFrozen) return;

    if (e.code === 'KeyX') {
      this.deployFlares();
    } else if (e.code === 'KeyC') {
      this.camMode = (this.camMode + 1) % 3;
      this._setStatus(this.camMode === 0 ? 'CHASE CAMERA' : this.camMode === 1 ? 'TACTICAL CAMERA' : 'COCKPIT VIEW', 1.4);
    } else if (e.code === 'KeyG' && this.player) {
      this.player.gearDown = !this.player.gearDown;
      const g = this.player.mesh.getObjectByName('gear');
      if (g) g.visible = this.player.gearDown;
      this.audio?.playGear?.(this.player.gearDown);
      this._setStatus(this.player.gearDown ? 'LANDING GEAR DOWN' : 'LANDING GEAR UP', 1.4);
    } else if (e.code === 'KeyF') {
      this.firePlayerMissile();
    }
  }

  _onKeyUp(e) {
    this.keys[e.code] = false;
  }

  _setStatus(text, duration = 2.2) {
    this.statusText = text;
    this.statusTimer = duration;
  }

  _clearSceneGroups() {
    const disposeGroup = (grp) => {
      while (grp.children.length > 0) {
        grp.remove(grp.children[0]);
      }
    };
    disposeGroup(this.worldGroup);
    disposeGroup(this.fxGroup);

    this.aiEntities = [];
    this.remotePlayers.clear();
    this.bullets = [];
    this.missiles = [];
    this.flaresList = [];
    this.smokePuffs = [];
    this.explosions = [];
    this.clouds = [];
    this.runwayLights = [];
    this.radarDish = null;
    this.checkpoints = [];
    this.resupplyRings = [];
    this.vipEntity = null;
    this.player = null;
    this.showcaseJet = null;
    this._resetLockState();
    this.autoTakeoff = false;
    this.autoTakeoffTimer = 0;
    this.autoTakeoffGearDone = false;

    this._clearMarkerPools();
    const markers = document.getElementById('plane-markers');
    if (markers) markers.innerHTML = '';
    const arrows = document.getElementById('offscreen-markers');
    if (arrows) arrows.innerHTML = '';
    const speedEl = document.getElementById('hud-speedlines');
    if (speedEl) speedEl.classList.add('hidden');
  }

  stopGame() {
    this.mode = 'menu';
    this.roundOverFrozen = false;
    this.keys = {};
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio?.stopEngine?.();
    this.onLockUpdate?.(null);
    this._clearSceneGroups();
  }

  _startLoop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.clock.getDelta();
    this.rafId = requestAnimationFrame(this._loop);
  }

  // =========================================================
  // TERRAIN & WORLD BUILDING
  // =========================================================
  getGroundHeight(x, z) {
    const hs = this.mapConfig?.heightScale ?? 185;
    const n1 = fbm(x * 0.00085 + 12.4, z * 0.00085 - 7.1, 4);
    const ridged = 1 - Math.abs(fbm(x * 0.0014 - 3.2, z * 0.0014 + 5.7, 3) * 2 - 1);
    let h = Math.pow(n1, 1.35) * hs * 0.85 + Math.pow(ridged, 2.2) * hs * 0.55 - 22;

    const dx = Math.abs(x);
    const dz = Math.max(0, Math.abs(z) - 400);
    const distBase = Math.hypot(dx * 1.15, dz);
    const valleyBlend = THREE.MathUtils.smoothstep(distBase, 95, 420);
    h = THREE.MathUtils.lerp(12, h, valleyBlend);

    const borderDist = Math.hypot(x, z);
    const rim = THREE.MathUtils.smoothstep(borderDist, 1450, 2150);
    h += rim * hs * 0.95;

    return h;
  }

  _buildWorld() {
    const m = this.mapConfig || MAPS.mountain || {};
    const skyCol = toColor(m.sky, 0x3b6ea5);
    const fogCol = toColor(m.fog, 0xa8c8e8);
    const lowCol = toColor(m.groundLow, 0x3d6338);
    const midCol = toColor(m.groundMid, 0x5c6458);
    const highCol = toColor(m.groundHigh, 0xe8edf2);
    const treeCol = toColor(m.tree, 0x24472c);

    this.scene.background = fogCol;
    this.scene.fog = new THREE.FogExp2(fogCol.getHex(), 0.00033);

    const sunDir = new THREE.Vector3(0.58, 0.56, 0.42).normalize();
    this.worldGroup.add(createSkyDome(skyCol, fogCol, sunDir));

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3b4d34, 0.9);
    this.worldGroup.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.15);
    sun.position.copy(sunDir).multiplyScalar(1100);
    if (this.quality !== 'low') {
      sun.castShadow = true;
      sun.shadow.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024);
      sun.shadow.camera.near = 200;
      sun.shadow.camera.far = 2600;
      const d = 700;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
    }
    this.worldGroup.add(sun);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rim.position.set(-600, 220, -450);
    this.worldGroup.add(rim);

    const segs = this.quality === 'high' ? 140 : this.quality === 'low' ? 68 : 104;
    const tGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, this.getGroundHeight(x, z));
    }
    tGeo.computeVertexNormals();
    const norm = tGeo.attributes.normal;

    const colors = new Float32Array(pos.count * 3);
    const cTemp = new THREE.Color();
    const rockCol = new THREE.Color(0x52575e);
    const sandCol = new THREE.Color(0x9c8b68);
    const hs = m.heightScale ?? 185;

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const ny = norm.getY(i);
      const slope = 1 - Math.max(0, ny);
      const tElev = THREE.MathUtils.clamp((y - WATER_LEVEL) / (hs * 1.1), 0, 1);

      if (y < WATER_LEVEL + 4) {
        cTemp.copy(sandCol).lerp(lowCol, THREE.MathUtils.clamp((y - WATER_LEVEL) / 4, 0, 1));
      } else if (tElev < 0.45) {
        cTemp.copy(lowCol).lerp(midCol, tElev / 0.45);
      } else {
        cTemp.copy(midCol).lerp(highCol, THREE.MathUtils.clamp((tElev - 0.45) / 0.48, 0, 1));
      }

      if (slope > 0.24 && y > 18) {
        cTemp.lerp(rockCol, THREE.MathUtils.clamp((slope - 0.24) * 3.1, 0, 0.88));
      }

      const noiseTint = 0.92 + hash2(pos.getX(i) * 0.05, pos.getZ(i) * 0.05) * 0.16;
      colors[i * 3] = Math.min(1, cTemp.r * noiseTint);
      colors[i * 3 + 1] = Math.min(1, cTemp.g * noiseTint);
      colors[i * 3 + 2] = Math.min(1, cTemp.b * noiseTint);
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const grainTex = createTerrainGrainTexture();
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: grainTex,
      roughness: 0.92,
      metalness: 0.04
    });
    const terrain = new THREE.Mesh(tGeo, terrainMat);
    terrain.receiveShadow = true;
    this.worldGroup.add(terrain);

    this.waterTex = createWaterTexture();
    const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x165c85,
      map: this.waterTex,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = WATER_LEVEL;
    this.worldGroup.add(water);

    this._buildAirbase();
    this._buildForest(treeCol);
    this._buildClouds();
    this._buildResupplyRings();
  }

  _buildAirbase() {
    const baseY = 12.18;
    const rwTex = createRunwayTexture();
    const rwMat = new THREE.MeshStandardMaterial({
      map: rwTex,
      roughness: 0.85,
      metalness: 0.08
    });
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY_WIDTH, RUNWAY_LENGTH), rwMat);
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(0, baseY, 0);
    runway.receiveShadow = true;
    this.worldGroup.add(runway);

    const apronMat = new THREE.MeshStandardMaterial({ color: 0x333b45, roughness: 0.9 });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(76, 175), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(55, baseY - 0.02, -30);
    apron.receiveShadow = true;
    this.worldGroup.add(apron);

    const hangarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.35 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    for (const hz of [-82, -28]) {
      const hMesh = new THREE.Mesh(new THREE.BoxGeometry(28, 12, 34), hangarMat);
      hMesh.position.set(78, baseY + 6, hz);
      hMesh.castShadow = true;
      hMesh.receiveShadow = true;
      this.worldGroup.add(hMesh);

      const roof = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 34.4, 12, 1, false, 0, Math.PI), hangarMat);
      roof.rotation.z = Math.PI / 2;
      roof.rotation.y = Math.PI / 2;
      roof.position.set(78, baseY + 12, hz);
      roof.castShadow = true;
      this.worldGroup.add(roof);

      const door = new THREE.Mesh(new THREE.PlaneGeometry(20, 9), doorMat);
      door.rotation.y = -Math.PI / 2;
      door.position.set(63.9, baseY + 4.5, hz);
      this.worldGroup.add(door);
    }

    const towerMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.55 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.7,
      roughness: 0.15,
      metalness: 0.8
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(8, 28, 8), towerMat);
    shaft.position.set(58, baseY + 14, 34);
    shaft.castShadow = true;
    this.worldGroup.add(shaft);

    const cab = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 5.4, 6.2, 8), glassMat);
    cab.position.set(58, baseY + 30.5, 34);
    this.worldGroup.add(cab);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 7.8, 1.4, 8), towerMat);
    cap.position.set(58, baseY + 34.2, 34);
    this.worldGroup.add(cap);

    const dishGroup = new THREE.Group();
    dishGroup.position.set(58, baseY + 37, 34);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 3.6, 6), towerMat);
    dishGroup.add(mast);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 1.1, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.45 })
    );
    bar.position.y = 1.9;
    dishGroup.add(bar);
    this.worldGroup.add(dishGroup);
    this.radarDish = dishGroup;

    const bulbGeo = new THREE.SphereGeometry(0.75, 6, 6);
    for (let i = 0; i < 11; i++) {
      const z = -RUNWAY_LENGTH * 0.48 + (i / 10) * RUNWAY_LENGTH * 0.96;
      for (const side of [-1, 1]) {
        const mat = new THREE.MeshBasicMaterial({ color: i === 0 || i === 10 ? 0xf59e0b : 0xfef3c7 });
        const bulb = new THREE.Mesh(bulbGeo, mat);
        bulb.position.set(side * (RUNWAY_WIDTH * 0.54), baseY + 0.9, z);
        this.worldGroup.add(bulb);
      }
    }

    for (let i = 1; i <= 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const strobe = new THREE.Mesh(new THREE.SphereGeometry(1.15, 6, 6), mat);
      strobe.position.set(0, baseY + 2.2, RUNWAY_LENGTH * 0.5 + i * 32);
      this.worldGroup.add(strobe);
      this.runwayLights.push({ mesh: strobe, mat, index: i });
    }
  }

  _buildForest(treeCol) {
    const count = this.quality === 'high' ? 420 : this.quality === 'low' ? 120 : 250;
    const coneGeo = new THREE.ConeGeometry(4.2, 16, 6);
    coneGeo.translate(0, 8, 0);
    const mat = new THREE.MeshStandardMaterial({ color: treeCol, roughness: 0.95 });
    const inst = new THREE.InstancedMesh(coneGeo, mat, count);
    inst.receiveShadow = false;
    const dummy = new THREE.Object3D();
    let placed = 0;
    let attempts = 0;

    while (placed < count && attempts < count * 8) {
      attempts++;
      const angle = Math.random() * Math.PI * 2;
      const dist = 170 + Math.random() * 1450;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (Math.abs(x) < 130 && Math.abs(z) < 420) continue;

      const y = this.getGroundHeight(x, z);
      if (y < WATER_LEVEL + 6 || y > 96) continue;

      dummy.position.set(x, y - 0.8, z);
      const s = 0.72 + Math.random() * 1.1;
      dummy.scale.set(s, s * (0.9 + Math.random() * 0.4), s);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    this.worldGroup.add(inst);
  }

  _buildClouds() {
    const count = this.quality === 'high' ? 28 : this.quality === 'low' ? 10 : 18;
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.98,
      transparent: true,
      opacity: 0.78
    });
    for (let i = 0; i < count; i++) {
      const grp = new THREE.Group();
      const puffs = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(this.sphereGeo, puffMat);
        const rx = 24 + Math.random() * 32;
        const ry = 10 + Math.random() * 14;
        const rz = 20 + Math.random() * 28;
        mesh.scale.set(rx, ry, rz);
        mesh.position.set((p - 1.5) * 26 + (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 22);
        grp.add(mesh);
      }
      grp.position.set((Math.random() - 0.5) * 3200, 320 + Math.random() * 290, (Math.random() - 0.5) * 3200);
      grp.userData.speed = 4 + Math.random() * 8;
      this.worldGroup.add(grp);
      this.clouds.push(grp);
    }
  }

  _buildResupplyRings() {
    const ringGeo = new THREE.TorusGeometry(26, 2.2, 10, 32);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.9,
      roughness: 0.25
    });
    const spots = [
      new THREE.Vector3(-420, 145, -240),
      new THREE.Vector3(460, 165, 290)
    ];
    spots.forEach(p => {
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.position.copy(p);
      this.worldGroup.add(mesh);
      this.resupplyRings.push({ mesh, pos: p, cooldown: 0 });
    });
  }

  // =========================================================
  // HANGAR SHOWCASE
  // =========================================================
  showShowcaseJet(aircraftSpec, liveryKey = 'steel') {
    this.mode = 'hangar';
    this.audio?.stopEngine?.();
    this._clearSceneGroups();

    this.scene.background = new THREE.Color(0x09101c);
    this.scene.fog = new THREE.FogExp2(0x09101c, 0.018);

    const amb = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85);
    this.worldGroup.add(amb);

    const keyLight = new THREE.SpotLight(0xfff1d6, 3.2, 80, Math.PI / 5, 0.45);
    keyLight.position.set(12, 18, 12);
    this.worldGroup.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.35);
    rimLight.position.set(-14, 6, -12);
    this.worldGroup.add(rimLight);

    const fill = new THREE.DirectionalLight(0x38bdf8, 0.8);
    fill.position.set(8, 3, -14);
    this.worldGroup.add(fill);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 12.2, 0.6, 48),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.25, metalness: 0.72 })
    );
    disc.position.y = -2.2;
    this.worldGroup.add(disc);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(11.2, 0.12, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = -1.85;
    this.worldGroup.add(glowRing);

    const jet = safeBuildJet(aircraftSpec || AIRCRAFT[0], liveryKey);
    jet.position.set(0, 0.2, 0);
    const ab = jet.getObjectByName('afterburner');
    if (ab) ab.visible = false;
    this.worldGroup.add(jet);
    this.showcaseJet = jet;
    this.showcaseAngle = 0.65;

    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(11, 4.2, 16);
    this.camera.lookAt(0, 0.2, 0);

    this._startLoop();
  }

  // =========================================================
  // MATCH SETUP & SPAWNING
  // =========================================================
  startMatch({
    aircraftSpec,
    livery = 'steel',
    mapKey = 'mountain',
    spMode = 'dogfight',
    difficulty = 'medium',
    isMultiplayer = false,
    mpMode = 'public',
    aiEnabled = true,
    network = null,
    team = 'blue',
    callsign = 'Pilot',
    queueIndex = 0,
    roundEndsAt = 0
  }) {
    this._clearSceneGroups();
    this._ensureMarkerContainers();

    this.mode = 'playing';
    this.roundOverFrozen = false;
    this.mapKey = mapKey;
    this.mapConfig = MAPS[mapKey] || MAPS.mountain || {};
    this.spMode = spMode;
    this.difficulty = difficulty;
    this.isMultiplayer = Boolean(isMultiplayer);
    this.mpMode = mpMode;
    this.aiEnabled = Boolean(aiEnabled);
    this.network = network;
    this.team = team;
    this.callsign = callsign;

    this.scores = { blue: 0, red: 0 };
    this.kills = 0;
    this.deaths = 0;
    this.wave = 1;
    this.livesLeft = 3;
    this.roundEndsAt = roundEndsAt || 0;
    this.timeLeft = this._initialTimer();
    this.checkpointIndex = 0;
    this.camMode = 0;
    this.camShake = 0;

    this._buildWorld();

    const spec = aircraftSpec || AIRCRAFT[0];
    this.playerMaxHp = spec.hp || 100;
    this.playerHp = this.playerMaxHp;
    this.ammoBullets = spec.ammo || 600;
    this.ammoMissiles = spec.missiles || 6;
    this.flares = MAX_FLARES;
    this.flareCooldown = 0;
    this.gunCooldown = 0;
    this.missileCooldown = 0;
    this.playerAlive = true;
    this.respawnTimer = 0;
    this.lastAttackerId = null;
    this.lastAttackerName = '';

    const pMesh = safeBuildJet(spec, livery);
    pMesh.traverse(obj => {
      if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = false; }
    });
    this.worldGroup.add(pMesh);

    const exhaustLight = new THREE.PointLight(0xffa726, 0, 22);
    exhaustLight.position.set(0, 0, 7.2);
    pMesh.add(exhaustLight);

    this.player = {
      id: 'player',
      name: callsign,
      team,
      spec,
      mesh: pMesh,
      afterburner: pMesh.getObjectByName('afterburner'),
      exhaustLight,
      gearDown: true,
      speed: 0,
      throttle: 0.85,
      pitchRate: 0,
      rollRate: 0,
      yawRate: 0,
      hp: this.playerMaxHp,
      maxHp: this.playerMaxHp
    };

    this._spawnOnRunway(queueIndex);

    if (this.aiEnabled && this.spMode !== 'free_flight') {
      this._spawnModeAI();
    }
    if (this.spMode === 'patrol') {
      this._spawnCheckpoints();
    }
    if (this.spMode === 'escort') {
      this._spawnVIP();
    }

    const q = this.player.mesh.quaternion;
    this.camPosSmooth.copy(this.player.mesh.position).add(new THREE.Vector3(0, 6.4, 22.5).applyQuaternion(q));
    this.camLookSmooth.copy(this.player.mesh.position).add(new THREE.Vector3(0, 1.2, -32).applyQuaternion(q));
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();

    this.audio?.ensureContext?.();
    this.audio?.startGameMusic?.(this.isMultiplayer && this.mpMode === 'public' ? 'air_superiority' : this.spMode);
    this.audio?.startEngine?.();

    this._startLoop();
  }

  _initialTimer() {
    if (this.roundEndsAt > Date.now()) {
      return Math.max(0, (this.roundEndsAt - Date.now()) / 1000);
    }
    if (this.spMode === 'free_flight' || this.spMode === 'survival' || this.spMode === 'patrol') return null;
    if (this.spMode === 'escort') return 180;
    return 300;
  }

  _spawnOnRunway(queueIndex = 0) {
    if (!this.player) return;
    const laneX = ((queueIndex % 2) === 0 ? -1 : 1) * Math.min(8, Math.floor((queueIndex + 1) / 2) * 6);
    const startZ = this.team === 'red' ? -165 + (queueIndex % 4) * 16 : 165 - (queueIndex % 4) * 16;
    const heading = this.team === 'red' ? Math.PI : 0;

    this.player.mesh.position.set(laneX, 14.38, startZ);
    this.player.mesh.rotation.set(0, heading, 0, 'YXZ');
    this.player.speed = 55;
    this.player.throttle = 0.85;
    this.player.pitchRate = 0;
    this.player.rollRate = 0;
    this.player.yawRate = 0;
    this.player.gearDown = true;
    const gear = this.player.mesh.getObjectByName('gear');
    if (gear) gear.visible = true;

    this.autoTakeoff = true;
    this.autoTakeoffTimer = 0;
    this.autoTakeoffHeading = heading;
    this.autoTakeoffGearDone = false;

    this.playerHp = this.playerMaxHp;
    this.player.hp = this.playerMaxHp;
    this.ammoBullets = this.player.spec.ammo || 600;
    this.ammoMissiles = this.player.spec.missiles || 6;
    this.flares = MAX_FLARES;
    this.flareCooldown = 0;
    this.playerAlive = true;
    this.player.mesh.visible = true;
    this.lastAttackerId = null;
    this.lastAttackerName = '';
    this._resetLockState();

    this._setStatus('AUTO TAKEOFF ENGAGED', 1.8);
  }

  resetRoundPositions(queueIndex = 0, roundEndsAt = 0) {
    this.roundOverFrozen = false;
    this.scores = { blue: 0, red: 0 };
    this.roundEndsAt = roundEndsAt || (Date.now() + 300_000);
    this.timeLeft = this._initialTimer();
    this._clearProjectiles();
    this._spawnOnRunway(queueIndex);
    this._setStatus('NEW ROUND — AUTO TAKEOFF', 2.2);
  }

  _clearProjectiles() {
    for (const arr of [this.bullets, this.missiles, this.flaresList]) {
      for (const item of arr) {
        if (item.mesh) this.fxGroup.remove(item.mesh);
      }
      arr.length = 0;
    }
  }

  _aiMaxFlares() {
    return this.difficulty === 'easy' ? 1 : this.difficulty === 'hard' ? 3 : 2;
  }

  _spawnModeAI() {
    if (this.spMode === 'dogfight') {
      this._spawnAI('RIVAL-1', 'red', new THREE.Vector3(0, 175, -620), AIRCRAFT[2] || AIRCRAFT[0]);
    } else if (this.spMode === 'air_superiority') {
      this._spawnAI('WING-1', 'blue', new THREE.Vector3(-120, 165, 220), AIRCRAFT[0]);
      this._spawnAI('WING-2', 'blue', new THREE.Vector3(120, 165, 240), AIRCRAFT[1] || AIRCRAFT[0]);
      this._spawnAI('BANDIT-1', 'red', new THREE.Vector3(-180, 180, -640), AIRCRAFT[0]);
      this._spawnAI('BANDIT-2', 'red', new THREE.Vector3(0, 200, -720), AIRCRAFT[2] || AIRCRAFT[0]);
      this._spawnAI('BANDIT-3', 'red', new THREE.Vector3(180, 175, -660), AIRCRAFT[1] || AIRCRAFT[0]);
    } else if (this.spMode === 'survival') {
      this._spawnWave(this.wave);
    } else if (this.spMode === 'escort') {
      this._spawnAI('INTERCEPT-1', 'red', new THREE.Vector3(-360, 210, -740), AIRCRAFT[0]);
      this._spawnAI('INTERCEPT-2', 'red', new THREE.Vector3(360, 220, -780), AIRCRAFT[2] || AIRCRAFT[0]);
    } else if (this.spMode === 'patrol') {
      this._spawnAI('ROVER-1', 'red', new THREE.Vector3(-420, 210, -680), AIRCRAFT[0]);
      this._spawnAI('ROVER-2', 'red', new THREE.Vector3(480, 220, 260), AIRCRAFT[0]);
    }
  }

  _spawnWave(waveNum) {
    const count = Math.min(6, 1 + waveNum);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const pos = new THREE.Vector3(Math.cos(ang) * 760, 185 + (i % 3) * 35, Math.sin(ang) * 760);
      this._spawnAI(`W${waveNum}-${i + 1}`, 'red', pos, AIRCRAFT[i % AIRCRAFT.length]);
    }
    this._setStatus(`WAVE ${waveNum} INCOMING`, 2.4);
  }

  _spawnAI(name, team, pos, spec) {
    const livery = team === 'red' ? 'crimson' : 'steel';
    const mesh = safeBuildJet(spec || AIRCRAFT[0], livery);
    mesh.position.copy(pos);
    mesh.lookAt(0, pos.y, 0);
    this.worldGroup.add(mesh);
    const maxHp = Math.round((spec?.hp || 100) * (this.difficulty === 'easy' ? 0.8 : this.difficulty === 'hard' ? 1.25 : 1.0));
    const entity = {
      id: `ai-${name}-${Math.floor(Math.random() * 9999)}`,
      name,
      team,
      spec: spec || AIRCRAFT[0],
      mesh,
      afterburner: mesh.getObjectByName('afterburner'),
      hp: maxHp,
      maxHp,
      alive: true,
      speed: 135,
      gunCd: 0.8 + Math.random(),
      missileCd: 6 + Math.random() * 6,
      flareCd: 0,
      flares: this._aiMaxFlares(),
      respawnTimer: 0,
      smokeAccum: 0,
      // Tactical state machine fields
      state: 'chase', // 'chase' | 'extend' | 'break_turn' | 'defensive_jink' | 'evade_missile'
      stateTimer: 0,
      stateDuration: 5.5,
      maxChaseTime: 5.0 + Math.random() * 2.5,
      evadeSide: Math.random() > 0.5 ? 1 : -1,
      evadePitchBias: (Math.random() - 0.5) * 0.45,
      phase: Math.random() * Math.PI * 2,
      justHitTimer: 0,
      bankRoll: 0,
      isRemote: false,
      isAI: true
    };
    const gear = mesh.getObjectByName('gear');
    if (gear) gear.visible = false;
    this.aiEntities.push(entity);
    return entity;
  }

  _spawnVIP() {
    const spec = AIRCRAFT[AIRCRAFT.length - 1] || AIRCRAFT[0];
    const mesh = safeBuildJet(spec, 'steel');
    mesh.scale.setScalar(1.45);
    mesh.position.set(0, 185, 0);
    this.worldGroup.add(mesh);
    const gear = mesh.getObjectByName('gear');
    if (gear) gear.visible = false;
    this.vipEntity = {
      id: 'vip-1',
      name: 'VIP-1',
      team: 'blue',
      mesh,
      hp: 340,
      maxHp: 340,
      alive: true,
      angle: 0,
      isVIP: true
    };
  }

  _spawnCheckpoints() {
    const pts = [
      new THREE.Vector3(0, 145, -520),
      new THREE.Vector3(520, 195, -420),
      new THREE.Vector3(640, 175, 360),
      new THREE.Vector3(-420, 210, 480),
      new THREE.Vector3(-540, 165, -240)
    ];
    const geo = new THREE.TorusGeometry(42, 3.2, 10, 36);
    pts.forEach((p, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: idx === 0 ? 0xfbbf24 : 0x64748b,
        emissive: idx === 0 ? 0xd97706 : 0x1e293b,
        emissiveIntensity: idx === 0 ? 1.2 : 0.25,
        transparent: true,
        opacity: idx === 0 ? 0.95 : 0.45
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(p);
      this.worldGroup.add(mesh);
      this.checkpoints.push({ mesh, mat, pos: p, cleared: false });
    });
  }

  // =========================================================
  // MULTIPLAYER REMOTE PLAYERS & PVP MISSILE SYNC
  // =========================================================
  syncRemotePlayer(msg) {
    if (!msg || !msg.id) return;
    if (this.network && msg.id === this.network.playerId) return;

    let rp = this.remotePlayers.get(msg.id);
    if (!rp) {
      const spec = AIRCRAFT.find(a => a.id === msg.aircraft) || AIRCRAFT[0];
      const livery = msg.team === 'red' ? 'crimson' : 'steel';
      const mesh = safeBuildJet(spec, livery);
      const gear = mesh.getObjectByName('gear');
      if (gear) gear.visible = false;
      this.worldGroup.add(mesh);

      rp = {
        id: msg.id,
        name: msg.name || 'Pilot',
        team: msg.team || 'red',
        spec,
        mesh,
        afterburner: mesh.getObjectByName('afterburner'),
        targetPos: new THREE.Vector3(0, 120, 0),
        targetQuat: new THREE.Quaternion(),
        hp: msg.hp ?? spec.hp ?? 100,
        maxHp: spec.hp ?? 100,
        kills: msg.kills || 0,
        deaths: msg.deaths || 0,
        alive: msg.alive !== false,
        smokeAccum: 0,
        isRemote: true
      };
      this.remotePlayers.set(msg.id, rp);
    }

    if (msg.name) rp.name = msg.name;
    if (msg.team) rp.team = msg.team;
    if (typeof msg.kills === 'number') rp.kills = msg.kills;
    if (typeof msg.deaths === 'number') rp.deaths = msg.deaths;
    if (typeof msg.hp === 'number') rp.hp = msg.hp;
    if (typeof msg.alive === 'boolean') rp.alive = msg.alive;
    if (Array.isArray(msg.p) && msg.p.length === 3) {
      rp.targetPos.set(msg.p[0], msg.p[1], msg.p[2]);
      if (rp.mesh.position.lengthSq() === 0) rp.mesh.position.copy(rp.targetPos);
    }
    if (Array.isArray(msg.q) && msg.q.length === 4) {
      rp.targetQuat.set(msg.q[0], msg.q[1], msg.q[2], msg.q[3]);
      if (rp.mesh.quaternion.x === 0 && rp.mesh.quaternion.y === 0 && rp.mesh.quaternion.z === 0 && rp.mesh.quaternion.w === 1) {
        rp.mesh.quaternion.copy(rp.targetQuat);
      }
    }
    rp.mesh.visible = rp.alive;
  }

  removeRemotePlayer(id) {
    const rp = this.remotePlayers.get(id);
    if (!rp) return;
    this.worldGroup.remove(rp.mesh);
    this.remotePlayers.delete(id);
  }

  syncIncomingMissile(msg) {
    if (!msg || !msg.missileId || this.mode !== 'playing') return;
    if (this.missiles.some(m => m.missileId === msg.missileId)) return;

    const myId = this.network?.playerId;
    if (msg.attackerId && msg.attackerId === myId) return;

    const targetIsPlayer = Boolean(myId && msg.targetId === myId);
    const origin = Array.isArray(msg.origin)
      ? new THREE.Vector3(msg.origin[0], msg.origin[1], msg.origin[2])
      : new THREE.Vector3(0, 150, 0);
    const dir = Array.isArray(msg.dir)
      ? new THREE.Vector3(msg.dir[0], msg.dir[1], msg.dir[2]).normalize()
      : new THREE.Vector3(0, 0, -1);

    let targetObj = null;
    if (targetIsPlayer) {
      targetObj = this.player;
      this.audio?.playMissileWarning?.(0.75);
      this.onKillFeed?.(`MISSILE LAUNCH — ${msg.attackerName || 'Enemy'} locked onto you!`);
    } else if (msg.targetId && this.remotePlayers.has(msg.targetId)) {
      targetObj = this.remotePlayers.get(msg.targetId);
    }

    this._createMissileMesh({
      missileId: msg.missileId,
      ownerId: msg.attackerId || 'remote',
      ownerTeam: msg.attackerTeam || 'red',
      target: targetObj,
      targetId: msg.targetId || null,
      targetIsPlayer,
      isRemoteVisual: true,
      origin,
      dir,
      speed: Number(msg.speed) || 355
    });
  }

  removeIncomingMissile(msg) {
    if (!msg || !msg.missileId) return;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      if (m.missileId === msg.missileId) {
        if (msg.exploded) {
          this.spawnExplosion(m.mesh.position, 0.7);
        }
        this.fxGroup.remove(m.mesh);
        this.missiles.splice(i, 1);
      }
    }
  }

  handleRemoteFlare(msg) {
    if (!msg || this.mode !== 'playing') return;
    const pos = Array.isArray(msg.pos)
      ? new THREE.Vector3(msg.pos[0], msg.pos[1], msg.pos[2])
      : null;

    let decoyFlare = null;
    if (pos) {
      for (let i = 0; i < 5; i++) {
        const f = this._spawnFlarePuff(pos, new THREE.Vector3((Math.random() - 0.5) * 45, -18 - Math.random() * 14, (Math.random() - 0.5) * 45));
        if (!decoyFlare) decoyFlare = f;
      }
    }

    const deflectedIds = new Set(Array.isArray(msg.missileIds) ? msg.missileIds : []);
    for (const m of this.missiles) {
      if (m.decoyed) continue;
      const matchesId = m.missileId && deflectedIds.has(m.missileId);
      const matchesTarget = msg.playerId && m.targetId === msg.playerId && pos && m.mesh.position.distanceTo(pos) < FLARE_DECOY_RANGE;
      if (matchesId || matchesTarget) {
        m.decoyed = true;
        m.decoyFlare = decoyFlare;
        m.decoyPos = decoyFlare ? decoyFlare.mesh.position.clone() : (pos ? pos.clone() : null);
        if (m.ownerId === (this.network?.playerId || 'player')) {
          this.onKillFeed?.(`${msg.playerName || 'Target'} flared off your missile!`);
        }
      }
    }
  }

  applyIncomingPvPHit(dmg, attackerId, attackerName) {
    if (!this.playerAlive || this.roundOverFrozen) return;
    const damage = Math.max(0, Number(dmg) || 0);
    this.playerHp = Math.max(0, this.playerHp - damage);
    this.player.hp = this.playerHp;
    this.lastAttackerId = attackerId || this.lastAttackerId;
    this.lastAttackerName = attackerName || this.lastAttackerName;
    this.camShake = Math.min(2.2, this.camShake + 0.75);
    this.audio?.playHit?.();
    this.onDamage?.(damage);

    if (this.playerHp <= 0) {
      this._handlePlayerDeath(this.lastAttackerId, this.lastAttackerName || 'Enemy Pilot');
    }
  }

  // =========================================================
  // WEAPONS & COUNTERMEASURES
  // =========================================================
  _firePlayerCannon() {
    if (!this.player || !this.playerAlive || this.gunCooldown > 0 || this.ammoBullets <= 0) return;
    this.gunCooldown = 0.075;
    this.ammoBullets--;
    this.camShake = Math.min(0.65, this.camShake + 0.06);
    this.audio?.playGun?.();

    const q = this.player.mesh.quaternion;
    const fwd = _v1.set(0, 0, -1).applyQuaternion(q).normalize();
    const side = ((this.ammoBullets % 2) === 0 ? -1 : 1) * 1.45;
    const origin = this.player.mesh.position.clone().add(new THREE.Vector3(side, -0.3, -2.5).applyQuaternion(q));

    const aimDir = fwd.clone();
    if (this.lockedTarget?.mesh) {
      const toT = this.lockedTarget.mesh.position.clone().sub(origin);
      const dist = toT.length();
      toT.normalize();
      if (dist < 760 && toT.dot(fwd) > 0.96) aimDir.lerp(toT, 0.45).normalize();
    }

    this._spawnBullet(origin, aimDir, 560, this.network?.playerId || 'player', this.team, 14, true);
  }

  firePlayerMissile() {
    if (!this.player || !this.playerAlive || this.roundOverFrozen) return;
    if (this.missileCooldown > 0 || this.ammoMissiles <= 0) return;
    if (!this.lockedTarget || !this.lockedTarget.locked) {
      this._setStatus(this.lockedTarget?.locking ? 'ACQUIRING LOCK...' : 'NO MISSILE LOCK', 1.0);
      return;
    }

    this.ammoMissiles--;
    this.missileCooldown = 0.85;
    this.camShake = Math.min(1.5, this.camShake + 0.42);
    this.audio?.playMissile?.();

    const q = this.player.mesh.quaternion;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q).normalize();
    const side = ((this.ammoMissiles % 2) === 0 ? -1 : 1) * 2.4;
    const origin = this.player.mesh.position.clone().add(new THREE.Vector3(side, -0.65, -1.8).applyQuaternion(q));
    const speed = Math.max(390, (this.player.spec.maxSpeed || 240) + 170);

    const myId = this.network?.playerId || 'player';
    const missileId = `${myId}-${Date.now()}-${++this.missileSeq}`;

    this._createMissileMesh({
      missileId,
      ownerId: myId,
      ownerTeam: this.team,
      target: this.lockedTarget.entity,
      targetId: this.lockedTarget.id,
      targetIsPlayer: false,
      isRemoteVisual: false,
      origin,
      dir: fwd,
      speed
    });

    if (this.isMultiplayer && this.network?.connected && this.lockedTarget.isRemote) {
      this.network.sendEvent({
        type: 'missile_fire',
        missileId,
        targetId: this.lockedTarget.id,
        origin: [origin.x, origin.y, origin.z],
        dir: [fwd.x, fwd.y, fwd.z],
        speed
      });
    }

    this._setStatus('FOX 2 — MISSILE AWAY', 1.3);
  }

  deployFlares() {
    if (!this.player || !this.playerAlive || this.roundOverFrozen) return;
    if (this.flares <= 0 || this.flareCooldown > 0) return;

    this.flares--;
    this.flareCooldown = 1.25;
    this.audio?.playFlare?.();

    const basePos = this.player.mesh.position.clone();
    const q = this.player.mesh.quaternion;
    let decoyFlare = null;

    for (let i = 0; i < 6; i++) {
      const side = (i % 2 === 0 ? -1 : 1) * (16 + Math.random() * 20);
      const vel = new THREE.Vector3(side, -10 - Math.random() * 14, 24 + Math.random() * 18).applyQuaternion(q);
      const f = this._spawnFlarePuff(basePos, vel);
      if (!decoyFlare) decoyFlare = f;
    }

    const deflectedRemoteIds = [];
    for (const m of this.missiles) {
      if (!m.targetIsPlayer || m.decoyed) continue;
      if (m.mesh.position.distanceTo(basePos) <= FLARE_DECOY_RANGE) {
        m.decoyed = true;
        m.decoyFlare = decoyFlare;
        m.decoyPos = decoyFlare ? decoyFlare.mesh.position.clone() : basePos.clone();
        if (m.isRemoteVisual && m.missileId) {
          deflectedRemoteIds.push(m.missileId);
        }
      }
    }

    if (deflectedRemoteIds.length > 0) {
      this._setStatus('FLARES DEPLOYED — MISSILE EVADED!', 1.8);
    } else {
      this._setStatus('FLARES DEPLOYED', 1.2);
    }

    if (this.isMultiplayer && this.network?.connected) {
      this.network.sendEvent({
        type: 'flare_deploy',
        pos: [basePos.x, basePos.y, basePos.z],
        missileIds: deflectedRemoteIds
      });
    }
  }

  _spawnFlarePuff(origin, vel) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const mesh = new THREE.Mesh(this.flareGeo, mat);
    mesh.position.copy(origin);
    this.fxGroup.add(mesh);
    const f = { mesh, vel, life: 2.3, smokeAccum: 0 };
    this.flaresList.push(f);
    return f;
  }

  _spawnBullet(origin, dir, speed, ownerId, ownerTeam, dmg, fromPlayer = false) {
    const mat = new THREE.MeshBasicMaterial({
      color: ownerTeam === 'red' ? 0xf87171 : 0xfde047
    });
    const mesh = new THREE.Mesh(this.bulletGeo, mat);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(dir));
    this.fxGroup.add(mesh);
    this.bullets.push({
      mesh,
      vel: dir.clone().multiplyScalar(speed),
      ownerId,
      ownerTeam,
      dmg,
      fromPlayer,
      life: 1.9
    });
  }

  _createMissileMesh({ missileId, ownerId, ownerTeam, target, targetId, targetIsPlayer, isRemoteVisual, origin, dir, speed }) {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(
      this.missileGeo,
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.45, roughness: 0.3 })
    );
    grp.add(body);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 2.2, 6),
      new THREE.MeshBasicMaterial({ color: targetIsPlayer ? 0xf97316 : 0xfef08a })
    );
    flame.rotation.x = Math.PI / 2;
    flame.position.z = 2.4;
    grp.add(flame);

    grp.position.copy(origin);
    grp.lookAt(origin.clone().add(dir));
    this.fxGroup.add(grp);

    const m = {
      missileId,
      ownerId,
      ownerTeam,
      target,
      targetId,
      targetIsPlayer,
      isRemoteVisual,
      decoyed: false,
      decoyFlare: null,
      decoyPos: null,
      aiReacted: false,
      vel: dir.clone().multiplyScalar(speed),
      speed,
      dmg: 62,
      life: 9.0,
      smokeAccum: 0,
      mesh: grp
    };
    this.missiles.push(m);
    return m;
  }

  spawnSmoke(pos, scale = 1.8, color = 0xe2e8f0) {
    if (this.smokePuffs.length > (this.quality === 'high' ? 280 : this.quality === 'low' ? 90 : 170)) {
      const oldest = this.smokePuffs.shift();
      this.fxGroup.remove(oldest.mesh);
    }
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.62,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(scale);
    this.fxGroup.add(mesh);
    this.smokePuffs.push({ mesh, mat, life: 0.95, maxLife: 0.95, scale });
  }

  spawnExplosion(pos, scale = 1.0) {
    this.audio?.playExplosion?.(scale);
    if (this.player?.mesh && this.player.mesh.position.distanceTo(pos) < 350) {
      this.camShake = Math.min(2.4, this.camShake + scale * 0.95);
    }

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 1 });
    const core = new THREE.Mesh(this.sphereGeo, coreMat);
    core.position.copy(pos);
    core.scale.setScalar(3.5 * scale);
    this.fxGroup.add(core);

    const shockMat = new THREE.MeshBasicMaterial({ color: 0xfff7ed, transparent: true, opacity: 0.85 });
    const shock = new THREE.Mesh(this.ringShockGeo, shockMat);
    shock.position.copy(pos);
    shock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    shock.scale.setScalar(2 * scale);
    this.fxGroup.add(shock);

    this.explosions.push({ core, coreMat, shock, shockMat, scale, life: 0.72, maxLife: 0.72 });

    const puffs = this.quality === 'low' ? 4 : 8;
    for (let i = 0; i < puffs; i++) {
      const p = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 14 * scale, (Math.random() - 0.5) * 10 * scale, (Math.random() - 0.5) * 14 * scale));
      this.spawnSmoke(p, (4 + Math.random() * 5) * scale, i % 2 === 0 ? 0xf97316 : 0x334155);
    }
  }

  // =========================================================
  // MAIN SIMULATION LOOP
  // =========================================================
  _loop() {
    this.rafId = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, this.clock.getDelta() || 0.016);

    if (this.mode === 'hangar') {
      if (this.showcaseJet) {
        this.showcaseAngle += dt * 0.48;
        this.showcaseJet.rotation.y = this.showcaseAngle;
        this.showcaseJet.position.y = 0.25 + Math.sin(this.showcaseAngle * 2.2) * 0.16;
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.mode !== 'playing') return;

    const tNow = performance.now() * 0.001;

    if (this.waterTex) {
      this.waterTex.offset.x = (tNow * 0.012) % 1;
      this.waterTex.offset.y = (tNow * 0.008) % 1;
    }
    if (this.radarDish) {
      this.radarDish.rotation.y += dt * 1.45;
    }
    for (const rl of this.runwayLights) {
      const wave = Math.floor(tNow * 8) % 6;
      const lit = (rl.index % 6) === wave;
      rl.mat.color.setHex(lit ? 0xffffff : 0xd97706);
      rl.mesh.scale.setScalar(lit ? 1.55 : 0.75);
    }
    for (const cl of this.clouds) {
      cl.position.x += cl.userData.speed * dt;
      if (cl.position.x > 1900) cl.position.x = -1900;
    }

    // Resupply rings: partial HP repair (30% max HP) + full rearm
    for (const r of this.resupplyRings) {
      r.mesh.rotation.y += dt * 0.9;
      r.mesh.rotation.z = Math.sin(tNow * 1.2) * 0.15;
      if (r.cooldown > 0) {
        r.cooldown -= dt;
        r.mesh.visible = r.cooldown <= 0;
      } else if (this.playerAlive && this.player.mesh.position.distanceTo(r.pos) < 34) {
        r.cooldown = 16;
        r.mesh.visible = false;

        const prevHp = this.playerHp;
        const healAmt = Math.round(this.playerMaxHp * RING_REPAIR_FRAC);
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + healAmt);
        const actualHeal = Math.round(this.playerHp - prevHp);
        this.player.hp = this.playerHp;

        this.ammoBullets = this.player.spec.ammo || 600;
        this.ammoMissiles = this.player.spec.missiles || 6;
        this.flares = MAX_FLARES;
        this.audio?.playCheckpoint?.();
        this._setStatus(
          actualHeal > 0 ? `REARMED · +${actualHeal} HP` : 'REARMED · HULL FULL',
          2.0
        );
      }
    }

    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) this.statusText = '';
    }

    if (!this.roundOverFrozen && this.timeLeft !== null) {
      if (this.isMultiplayer && this.roundEndsAt > 0) {
        this.timeLeft = Math.max(0, (this.roundEndsAt - Date.now()) / 1000);
        if (this.timeLeft <= 0) this.network?.sendEvent?.({ type: 'sync_time' });
      } else if (!this.isMultiplayer) {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft <= 0) this._handleSingleplayerTimeUp();
      }
    }

    if (!this.roundOverFrozen) {
      this._updatePlayer(dt);
      this._updateAI(dt, tNow);
      this._updateVIP(dt);
      this._updateCheckpoints(dt);
    }
    this._updateRemotePlayers(dt);
    this._updateBullets(dt);
    this._updateMissiles(dt);
    this._updateFlares(dt);
    this._updateSmokeAndExplosions(dt);

    this._updateCamera(dt);
    this.camera.updateMatrixWorld();
    this._updateLockOn(dt);
    this._renderPlaneMarkers();

    if (this.isMultiplayer && this.network?.connected && this.player) {
      this.netSyncAccum += dt;
      if (this.netSyncAccum >= 0.05) {
        this.netSyncAccum = 0;
        this.network.sendState(this.player.mesh.position, this.player.mesh.quaternion, this.playerHp, this.playerAlive);
      }
    }

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this._emitHud();
      this._renderRadar();
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updatePlayer(dt) {
    if (!this.player) return;

    if (!this.playerAlive) {
      this.audio?.updateEngine?.(0, 0);
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        if (!this.isMultiplayer && this.spMode === 'survival' && this.livesLeft <= 0) {
          this.onMatchEnd?.({
            title: 'Squadron Down',
            winner: `WAVE ${this.wave} REACHED`,
            summary: `Kills: ${this.kills} · Final Wave: ${this.wave}`
          });
          return;
        }
        this._spawnOnRunway(0);
      }
      return;
    }

    if (this.gunCooldown > 0) this.gunCooldown -= dt;
    if (this.missileCooldown > 0) this.missileCooldown -= dt;
    if (this.flareCooldown > 0) this.flareCooldown -= dt;

    const kUp = Boolean(this.keys['KeyW'] || this.keys['ArrowUp']);
    const kDown = Boolean(this.keys['KeyS'] || this.keys['ArrowDown']);
    const pitchUpKey = this.invertPitch ? kDown : kUp;
    const pitchDownKey = this.invertPitch ? kUp : kDown;
    const rollLeft = Boolean(this.keys['KeyA'] || this.keys['ArrowLeft']);
    const rollRight = Boolean(this.keys['KeyD'] || this.keys['ArrowRight']);
    const yawLeft = Boolean(this.keys['KeyQ']);
    const yawRight = Boolean(this.keys['KeyE']);
    const thrUp = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    const thrDown = Boolean(this.keys['ControlLeft'] || this.keys['ControlRight']);
    const firing = Boolean(this.keys['Space']);

    const maxSpd = this.player.spec.maxSpeed || 245;
    const mesh = this.player.mesh;

    if (this.autoTakeoff) {
      this.autoTakeoffTimer += dt;
      this.player.throttle = THREE.MathUtils.lerp(this.player.throttle, 0.96, Math.min(1, dt * 1.6));
      const targetSpd = 68 + this.player.throttle * (maxSpd - 68);
      this.player.speed = THREE.MathUtils.lerp(this.player.speed, targetSpd, Math.min(1, dt * 1.9));

      _euler.setFromQuaternion(mesh.quaternion, 'YXZ');
      let targetPitchAngle = 0;
      if (this.autoTakeoffTimer >= 0.72) {
        targetPitchAngle = mesh.position.y < 86 ? 0.24 : 0.08;
      }
      _euler.x = THREE.MathUtils.lerp(_euler.x, targetPitchAngle, Math.min(1, dt * 3.8));
      _euler.y = this.autoTakeoffHeading;
      _euler.z = THREE.MathUtils.lerp(_euler.z, 0, Math.min(1, dt * 6));
      mesh.quaternion.setFromEuler(_euler);

      const fwd = _v1.set(0, 0, -1).applyQuaternion(mesh.quaternion).normalize();
      mesh.position.addScaledVector(fwd, this.player.speed * dt);

      const groundY = Math.max(WATER_LEVEL, this.getGroundHeight(mesh.position.x, mesh.position.z));
      if (mesh.position.y < groundY + 2.2) {
        mesh.position.y = groundY + 2.2;
      }

      if (!this.autoTakeoffGearDone && mesh.position.y >= 34) {
        this.autoTakeoffGearDone = true;
        this.player.gearDown = false;
        const g = mesh.getObjectByName('gear');
        if (g) g.visible = false;
        this.audio?.playGear?.(false);
        this._setStatus('GEAR UP — CLIMBING', 1.4);
      }

      const manualOverride = (kUp || kDown || rollLeft || rollRight || yawLeft || yawRight) && mesh.position.y >= 30;
      const climbDone = mesh.position.y >= 102 || (this.autoTakeoffTimer >= 5.5 && mesh.position.y >= 38);
      if (manualOverride || climbDone) {
        this.autoTakeoff = false;
        this.player.pitchRate = 0;
        this.player.rollRate = 0;
        this.player.yawRate = 0;
        if (climbDone && !manualOverride) {
          this._setStatus('AIRBORNE — YOU HAVE CONTROL', 1.8);
        }
      }
    } else {
      const turnRate = this.player.spec.turn || 1.9;
      const targetPitch = (pitchUpKey ? 1 : 0) - (pitchDownKey ? 1 : 0);
      const targetRoll = (rollLeft ? 1 : 0) - (rollRight ? 1 : 0);
      const targetYaw = (yawLeft ? 1 : 0) - (yawRight ? 1 : 0);

      if (thrUp) this.player.throttle = Math.min(1, this.player.throttle + dt * 0.65);
      if (thrDown) this.player.throttle = Math.max(0.18, this.player.throttle - dt * 0.72);

      const targetSpd = 68 + this.player.throttle * (maxSpd - 68);
      this.player.speed = THREE.MathUtils.lerp(this.player.speed, targetSpd, Math.min(1, dt * 1.9));

      this.player.pitchRate = THREE.MathUtils.lerp(this.player.pitchRate, targetPitch * turnRate * 1.15, Math.min(1, dt * 7.5));
      this.player.rollRate = THREE.MathUtils.lerp(this.player.rollRate, targetRoll * turnRate * 1.85, Math.min(1, dt * 8.5));
      const arcadeAutoYaw = this.arcade ? targetRoll * turnRate * 0.78 : 0;
      this.player.yawRate = THREE.MathUtils.lerp(this.player.yawRate, targetYaw * turnRate * 0.95 + arcadeAutoYaw, Math.min(1, dt * 6.5));

      if (Math.abs(this.player.pitchRate) > 0.001) {
        mesh.rotateX(this.player.pitchRate * dt);
      }
      if (Math.abs(this.player.rollRate) > 0.001) {
        mesh.rotateZ(this.player.rollRate * dt);
      }
      if (Math.abs(this.player.yawRate) > 0.001) {
        mesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), this.player.yawRate * dt);
      }

      if (this.arcade && !rollLeft && !rollRight) {
        _euler.setFromQuaternion(mesh.quaternion, 'YXZ');
        _euler.z = THREE.MathUtils.lerp(_euler.z, 0, Math.min(1, dt * 2.2));
        mesh.quaternion.setFromEuler(_euler);
      }

      const fwd = _v1.set(0, 0, -1).applyQuaternion(mesh.quaternion).normalize();
      mesh.position.addScaledVector(fwd, this.player.speed * dt);

      if (mesh.position.y > 760) mesh.position.y = 760;
      const hDist = Math.hypot(mesh.position.x, mesh.position.z);
      if (hDist > 1850) {
        mesh.position.x *= 1850 / hDist;
        mesh.position.z *= 1850 / hDist;
        const toCenter = new THREE.Vector3(-mesh.position.x, 0, -mesh.position.z).normalize();
        _q1.setFromUnitVectors(new THREE.Vector3(0, 0, -1), toCenter);
        mesh.quaternion.slerp(_q1, dt * 1.4);
        this._setStatus('LEAVING COMBAT ZONE', 0.6);
      }

      const groundY = Math.max(WATER_LEVEL, this.getGroundHeight(mesh.position.x, mesh.position.z));
      if (mesh.position.y < groundY + 2.2) {
        const overRunway = Math.abs(mesh.position.x) < RUNWAY_WIDTH * 0.65 && Math.abs(mesh.position.z) < RUNWAY_LENGTH * 0.55;
        if ((overRunway && this.player.gearDown) || Math.abs(fwd.y) < 0.25) {
          mesh.position.y = groundY + 2.2;
          if (fwd.y < 0) {
            _euler.setFromQuaternion(mesh.quaternion, 'YXZ');
            _euler.x = Math.max(0.02, _euler.x);
            mesh.quaternion.setFromEuler(_euler);
          }
        } else {
          this._handlePlayerDeath(null, 'Terrain Crash');
          return;
        }
      }
    }

    if (this.player.afterburner) {
      const flick = 0.85 + Math.random() * 0.35;
      const s = 0.45 + this.player.throttle * 1.15;
      this.player.afterburner.visible = this.player.throttle > 0.25;
      this.player.afterburner.scale.set(0.8 + this.player.throttle * 0.35, s * flick, 0.8 + this.player.throttle * 0.35);
    }
    if (this.player.exhaustLight) {
      this.player.exhaustLight.intensity = this.player.throttle > 0.65 ? (this.player.throttle - 0.5) * 3.5 : 0;
    }

    this.contrailAccum += dt;
    if (this.contrailAccum >= 0.055) {
      this.contrailAccum = 0;
      const speedRatio = this.player.speed / maxSpd;
      if (speedRatio > 0.72 || Math.abs(this.player.pitchRate) > 1.0) {
        const leftTip = mesh.position.clone().add(new THREE.Vector3(-4.6, 0, 1.1).applyQuaternion(mesh.quaternion));
        const rightTip = mesh.position.clone().add(new THREE.Vector3(4.6, 0, 1.1).applyQuaternion(mesh.quaternion));
        this.spawnSmoke(leftTip, 0.48, 0xf8fafc);
        this.spawnSmoke(rightTip, 0.48, 0xf8fafc);
      }
      if (this.playerHp < this.playerMaxHp * 0.5) {
        this.spawnSmoke(mesh.position.clone().add(new THREE.Vector3(0, 0, 3.5).applyQuaternion(mesh.quaternion)), 2.1, 0x334155);
      }
    }

    const speedLinesEl = document.getElementById('hud-speedlines');
    if (speedLinesEl) {
      speedLinesEl.classList.toggle('hidden', this.player.speed < maxSpd * 0.84);
    }

    if (firing) this._firePlayerCannon();

    this.audio?.updateEngine?.(this.player.throttle, this.player.speed);
  }

  _handlePlayerDeath(killerId, killerName) {
    if (!this.playerAlive) return;
    this.playerAlive = false;
    this.autoTakeoff = false;
    this.deaths++;
    this.respawnTimer = 3.0;
    this.player.mesh.visible = false;
    this._resetLockState();
    this.spawnExplosion(this.player.mesh.position, 1.75);
    this.audio?.updateEngine?.(0, 0);

    if (this.isMultiplayer && this.network?.connected) {
      this.network.sendEvent({
        type: 'died',
        killerId: killerId || null,
        killerName: killerName || 'Terrain Crash'
      });
    } else {
      const opp = this.team === 'blue' ? 'red' : 'blue';
      this.scores[opp]++;
      if (this.spMode === 'survival') this.livesLeft = Math.max(0, this.livesLeft - 1);
      this.onKillFeed?.(`${killerName || 'Terrain'} downed ${this.callsign}`);
      this._checkSPWin();
    }
    this._setStatus('SHOT DOWN — Respawning...', 2.8);
  }

  // =========================================================
  // TACTICAL DEFENSIVE AI (chase / extend / break_turn / jink / evade_missile)
  // =========================================================
  _enterAIState(ai, nextState, duration) {
    ai.state = nextState;
    ai.stateTimer = 0;
    ai.stateDuration = duration;
    if (nextState === 'break_turn' || nextState === 'evade_missile' || nextState === 'extend') {
      ai.evadeSide = Math.random() > 0.5 ? 1 : -1;
      ai.evadePitchBias = (Math.random() - 0.5) * 0.5;
    }
    if (nextState === 'chase') {
      ai.maxChaseTime = 4.6 + Math.random() * 2.8;
    }
  }

  _updateAI(dt, tNow) {
    const aggro = this.difficulty === 'easy' ? 0.68 : this.difficulty === 'hard' ? 1.24 : 0.96;
    const flareChance = this.difficulty === 'easy' ? 0.35 : this.difficulty === 'hard' ? 0.75 : 0.55;
    const flareRange = this.difficulty === 'easy' ? 350 : this.difficulty === 'hard' ? 490 : 420;
    const flareCdDur = this.difficulty === 'easy' ? 8.5 : this.difficulty === 'hard' ? 4.2 : 5.8;
    const breakReactionChance = this.difficulty === 'easy' ? 0.35 : this.difficulty === 'hard' ? 0.85 : 0.62;
    const worldUp = new THREE.Vector3(0, 1, 0);

    for (const ai of this.aiEntities) {
      if (!ai.alive) {
        ai.respawnTimer -= dt;
        if (ai.respawnTimer <= 0 && this.spMode !== 'survival') {
          const z = ai.team === 'red' ? -680 - Math.random() * 160 : 540 + Math.random() * 120;
          ai.mesh.position.set((Math.random() - 0.5) * 480, 175 + Math.random() * 60, z);
          ai.hp = ai.maxHp;
          ai.alive = true;
          ai.flares = this._aiMaxFlares();
          ai.flareCd = 0;
          ai.justHitTimer = 0;
          this._enterAIState(ai, 'chase', 6.0);
          ai.mesh.visible = true;
        }
        continue;
      }

      ai.stateTimer += dt;
      ai.gunCd -= dt;
      ai.missileCd -= dt;
      if (ai.flareCd > 0) ai.flareCd -= dt;
      if (ai.justHitTimer > 0) ai.justHitTimer -= dt;

      // Pick primary combat target
      let targetPos = null;
      let targetIsPlayer = false;
      let targetRef = null;
      let bestDist = Infinity;

      if (this.spMode === 'escort' && ai.team === 'red' && this.vipEntity?.alive) {
        targetRef = this.vipEntity;
        targetPos = this.vipEntity.mesh.position;
        bestDist = ai.mesh.position.distanceTo(targetPos);
      } else {
        if (this.playerAlive && ai.team !== this.team) {
          const d = ai.mesh.position.distanceTo(this.player.mesh.position);
          if (d < bestDist) {
            bestDist = d;
            targetPos = this.player.mesh.position;
            targetIsPlayer = true;
            targetRef = this.player;
          }
        }
        for (const other of this.aiEntities) {
          if (!other.alive || other.team === ai.team || other === ai) continue;
          const d = ai.mesh.position.distanceTo(other.mesh.position);
          if (d < bestDist) {
            bestDist = d;
            targetPos = other.mesh.position;
            targetIsPlayer = false;
            targetRef = other;
          }
        }
      }

      // Check closest active missile targeting this AI
      let incomingMsl = null;
      let incomingMslDist = Infinity;
      for (const m of this.missiles) {
        if (m.decoyed || m.target !== ai || m.isRemoteVisual) continue;
        const d = m.mesh.position.distanceTo(ai.mesh.position);
        if (d < incomingMslDist) {
          incomingMslDist = d;
          incomingMsl = m;
        }
      }

      const aiFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(ai.mesh.quaternion).normalize();
      const toTarget = targetPos
        ? targetPos.clone().sub(ai.mesh.position).normalize()
        : new THREE.Vector3(-ai.mesh.position.x, 180 - ai.mesh.position.y, -ai.mesh.position.z).normalize();

      // Assess whether a hostile is lining up shots or locking onto this AI
      let underNoseThreat = false;
      let threatFromBehind = false;
      let threatDir = toTarget;
      let threatDist = bestDist;

      if (targetRef?.mesh && targetRef !== this.vipEntity) {
        const enemyFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(targetRef.mesh.quaternion).normalize();
        const targetToAi = toTarget.clone().negate();
        const enemyNoseOn = enemyFwd.dot(targetToAi) > 0.72; // Within ~44° of AI
        const behindMe = aiFwd.dot(toTarget) < 0.25;         // Enemy abeam or behind
        if (enemyNoseOn && bestDist < 1050) {
          underNoseThreat = true;
          threatFromBehind = behindMe;
          threatDir = toTarget;
          threatDist = bestDist;
        }
      }

      const playerLockingMe =
        ai.team !== this.team &&
        this.lockTargetId === ai.id &&
        this.lockProgress > 0.45 &&
        this.playerAlive;

      if (playerLockingMe) {
        underNoseThreat = true;
        threatDist = ai.mesh.position.distanceTo(this.player.mesh.position);
        threatDir = this.player.mesh.position.clone().sub(ai.mesh.position).normalize();
      }

      // ---------------------------------------------------------
      // State Transitions
      // ---------------------------------------------------------
      if (incomingMsl) {
        if (ai.state !== 'evade_missile') {
          this._enterAIState(ai, 'evade_missile', 2.4);
        }
        // One flare decision per missile (keeps flares counterable & rewarding)
        if (!incomingMsl.aiReacted && incomingMslDist >= 150 && incomingMslDist <= flareRange) {
          incomingMsl.aiReacted = true;
          if (ai.flares > 0 && ai.flareCd <= 0 && Math.random() < flareChance) {
            ai.flares--;
            ai.flareCd = flareCdDur;
            const q = ai.mesh.quaternion;
            let decoyFlare = null;
            for (let k = 0; k < 5; k++) {
              const side = (k % 2 === 0 ? -1 : 1) * (14 + Math.random() * 16);
              const vel = new THREE.Vector3(side, -10 - Math.random() * 14, 22 + Math.random() * 14).applyQuaternion(q);
              const f = this._spawnFlarePuff(ai.mesh.position.clone(), vel);
              if (!decoyFlare) decoyFlare = f;
            }
            incomingMsl.decoyed = true;
            incomingMsl.decoyFlare = decoyFlare;
            incomingMsl.decoyPos = decoyFlare ? decoyFlare.mesh.position.clone() : ai.mesh.position.clone();
            this.onKillFeed?.(`${ai.name} deployed flares!`);
          }
        }
      } else if (ai.state === 'evade_missile') {
        if (ai.stateTimer > 0.9) {
          this._enterAIState(ai, 'extend', 2.2 + Math.random() * 1.1);
        }
      } else if (ai.state === 'chase') {
        const passedTarget = bestDist < 205 && aiFwd.dot(toTarget) < 0.15;
        const damagedUnderFire = ai.justHitTimer > 0 && bestDist < 850;

        if (damagedUnderFire) {
          this._enterAIState(ai, ai.hp < ai.maxHp * 0.6 ? 'defensive_jink' : 'break_turn', 1.8 + Math.random() * 1.0);
        } else if (passedTarget) {
          // Separation pass: fly past & re-angle instead of instant 180° nose glue
          this._enterAIState(ai, 'extend', 2.4 + Math.random() * 1.4);
        } else if (
          underNoseThreat &&
          (threatFromBehind || playerLockingMe || ai.hp < ai.maxHp * 0.65) &&
          ai.stateTimer > 1.1 &&
          Math.random() < breakReactionChance * dt * 2.4
        ) {
          this._enterAIState(ai, 'break_turn', 2.0 + Math.random() * 1.1);
        } else if (ai.stateTimer > ai.maxChaseTime && !(this.spMode === 'escort' && targetRef === this.vipEntity)) {
          // Prevent endless tail-chasing: briefly break off and reposition
          this._enterAIState(ai, 'extend', 2.3 + Math.random() * 1.2);
        }
      } else if (ai.state === 'break_turn') {
        if (ai.justHitTimer > 1.1 && ai.hp < ai.maxHp * 0.55) {
          this._enterAIState(ai, 'defensive_jink', 2.0 + Math.random() * 0.8);
        } else if (ai.stateTimer >= ai.stateDuration || (!underNoseThreat && ai.stateTimer > 1.4)) {
          this._enterAIState(ai, threatDist < 540 ? 'extend' : 'chase', threatDist < 540 ? 2.4 : 5.5);
        }
      } else if (ai.state === 'defensive_jink') {
        if (ai.stateTimer >= ai.stateDuration || bestDist > 920) {
          this._enterAIState(ai, bestDist < 580 ? 'extend' : 'chase', 2.4);
        }
      } else if (ai.state === 'extend') {
        if (ai.justHitTimer > 1.1 && bestDist < 720) {
          this._enterAIState(ai, 'defensive_jink', 1.8 + Math.random() * 0.9);
        } else if (ai.stateTimer >= ai.stateDuration || bestDist > 760) {
          this._enterAIState(ai, 'chase', 5.8);
        }
      }

      // ---------------------------------------------------------
      // Desired Flight Vector & Speed per State
      // ---------------------------------------------------------
      let desired = toTarget.clone();
      let speedMul = 0.64 + aggro * 0.14;
      let turnMul = 1.0 + aggro * 0.65;
      let wantBank = 0;

      if (ai.state === 'chase') {
        // Mild lead pursuit for smoother, more natural gun runs
        if (targetRef?.mesh && bestDist > 160 && bestDist < 850) {
          const tFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(targetRef.mesh.quaternion).normalize();
          const tSpeed = targetRef.speed || 150;
          const leadPt = targetPos.clone().addScaledVector(tFwd, Math.min(1.0, bestDist / 480) * tSpeed * 0.35);
          desired.copy(leadPt).sub(ai.mesh.position).normalize();
        }
        // Slight ease when tight behind target so it doesn't ram
        if (bestDist < 220) speedMul *= 0.88;
      } else if (ai.state === 'extend') {
        const away = threatDir.clone().negate();
        away.y = 0.16 + ai.evadePitchBias * 0.35;
        away.normalize();
        const lateral = new THREE.Vector3().crossVectors(away, worldUp);
        if (lateral.lengthSq() < 0.01) lateral.set(1, 0, 0);
        lateral.normalize().multiplyScalar(ai.evadeSide * 0.42);
        desired.copy(away).add(lateral).normalize();
        speedMul = 0.86 + aggro * 0.1; // Accelerate out cleanly
        turnMul = 1.2 + aggro * 0.35;
        wantBank = ai.evadeSide * 0.38;
      } else if (ai.state === 'break_turn') {
        const perp = new THREE.Vector3().crossVectors(threatDir, worldUp);
        if (perp.lengthSq() < 0.01) perp.set(1, 0, 0);
        perp.normalize().multiplyScalar(ai.evadeSide);
        perp.y = ai.evadePitchBias * 0.55;
        // Periodically blend slightly away to create a sweeping defensive arc
        desired.copy(perp).addScaledVector(threatDir, -0.32).normalize();
        speedMul = 0.78 + aggro * 0.08;
        turnMul = 1.35 + aggro * 0.52;
        wantBank = ai.evadeSide * 0.85;
      } else if (ai.state === 'defensive_jink') {
        const away = threatDir.clone().negate();
        const sideAxis = new THREE.Vector3().crossVectors(away, worldUp);
        if (sideAxis.lengthSq() < 0.01) sideAxis.set(1, 0, 0);
        sideAxis.normalize();
        const weave = Math.sin(tNow * 3.1 + ai.phase);
        desired.copy(away).addScaledVector(sideAxis, weave * 0.92);
        desired.y = Math.cos(tNow * 2.1 + ai.phase) * 0.36;
        desired.normalize();
        speedMul = 0.82 + aggro * 0.08;
        turnMul = 1.3 + aggro * 0.48;
        wantBank = weave * 0.75;
      } else if (ai.state === 'evade_missile' && incomingMsl) {
        const mDir = incomingMsl.vel.clone().normalize();
        const perp = new THREE.Vector3().crossVectors(mDir, worldUp);
        if (perp.lengthSq() < 0.01) perp.set(1, 0, 0);
        perp.normalize().multiplyScalar(ai.evadeSide);
        perp.y = ai.evadePitchBias * 0.65 - 0.18;
        desired.copy(perp).normalize();
        speedMul = 0.9;
        turnMul = 1.55 + aggro * 0.55;
        wantBank = ai.evadeSide * 0.95;
      }

      // Look-ahead terrain avoidance & ceiling/boundary clamp
      const groundY = Math.max(WATER_LEVEL, this.getGroundHeight(ai.mesh.position.x, ai.mesh.position.z));
      const aheadY = Math.max(WATER_LEVEL, this.getGroundHeight(ai.mesh.position.x + aiFwd.x * 105, ai.mesh.position.z + aiFwd.z * 105));
      const safeFloor = Math.max(groundY, aheadY) + 68;
      if (ai.mesh.position.y < safeFloor) {
        desired.y = Math.max(desired.y, 0.88);
        desired.normalize();
      } else if (ai.mesh.position.y > 680) {
        desired.y = Math.min(desired.y, -0.35);
        desired.normalize();
      }

      const hDist = Math.hypot(ai.mesh.position.x, ai.mesh.position.z);
      if (hDist > 1520) {
        const toCenter = new THREE.Vector3(-ai.mesh.position.x, Math.max(0, 220 - ai.mesh.position.y), -ai.mesh.position.z).normalize();
        desired.lerp(toCenter, 0.78).normalize();
      }

      // Visual banking roll into turns
      const sideRight = new THREE.Vector3().crossVectors(aiFwd, worldUp).normalize();
      const naturalTurnSign = sideRight.lengthSq() > 0.01 ? THREE.MathUtils.clamp(desired.dot(sideRight) * 2.2, -1, 1) : 0;
      const targetBank = Math.abs(wantBank) > 0.1 ? wantBank : naturalTurnSign * 0.65;
      ai.bankRoll = THREE.MathUtils.lerp(ai.bankRoll || 0, targetBank, Math.min(1, dt * 4.5));

      let upVec = worldUp.clone();
      if (Math.abs(desired.dot(upVec)) > 0.95) {
        upVec.set(1, 0, 0);
      } else {
        const bankAxis = new THREE.Vector3().crossVectors(desired, upVec).normalize();
        upVec.addScaledVector(bankAxis, ai.bankRoll * 0.9).normalize();
      }

      const lookMat = new THREE.Matrix4().lookAt(
        ai.mesh.position,
        ai.mesh.position.clone().add(desired),
        upVec
      );
      _q1.setFromRotationMatrix(lookMat);
      ai.mesh.quaternion.slerp(_q1, Math.min(1, dt * Math.min(2.55, turnMul)));

      const movedFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(ai.mesh.quaternion).normalize();
      const targetSpd = (ai.spec.maxSpeed || 210) * speedMul;
      ai.speed = THREE.MathUtils.lerp(ai.speed, targetSpd, Math.min(1, dt * 1.65));
      ai.mesh.position.addScaledVector(movedFwd, ai.speed * dt);
      if (ai.mesh.position.y < groundY + 20) ai.mesh.position.y = groundY + 20;

      if (ai.afterburner) {
        ai.afterburner.scale.setScalar((speedMul > 0.8 ? 1.05 : 0.78) + Math.random() * 0.25);
      }

      if (ai.hp < ai.maxHp * 0.5) {
        ai.smokeAccum += dt;
        if (ai.smokeAccum > 0.08) {
          ai.smokeAccum = 0;
          this.spawnSmoke(ai.mesh.position, 2.0, 0x334155);
        }
      }

      // Weapons fire mostly in offensive chase state (or opportunistic snapshot)
      const canShoot = ai.state === 'chase' || (ai.state === 'extend' && bestDist < 420);
      if (canShoot && targetRef && toTarget.dot(movedFwd) > 0.91 && bestDist < 620 && ai.gunCd <= 0) {
        ai.gunCd = 0.26 / aggro;
        const origin = ai.mesh.position.clone().add(movedFwd.clone().multiplyScalar(6));
        this._spawnBullet(origin, movedFwd, 460, ai.id, ai.team, Math.round(7 * aggro), false);
      }

      if (ai.state === 'chase' && targetRef && toTarget.dot(movedFwd) > 0.94 && bestDist < 880 && bestDist > 180 && ai.missileCd <= 0) {
        ai.missileCd = (12.0 - aggro * 2.5) + Math.random() * 4;
        const origin = ai.mesh.position.clone().add(movedFwd.clone().multiplyScalar(5));
        this._createMissileMesh({
          missileId: `ai-${ai.id}-${Date.now()}`,
          ownerId: ai.id,
          ownerTeam: ai.team,
          target: targetRef,
          targetId: targetRef.id,
          targetIsPlayer,
          isRemoteVisual: false,
          origin,
          dir: movedFwd,
          speed: 315
        });
        if (targetIsPlayer) {
          this.audio?.playMissileWarning?.(0.7);
          this.onKillFeed?.(`${ai.name} fired a missile!`);
        }
      }
    }

    if (!this.isMultiplayer && this.spMode === 'survival' && this.aiEntities.every(a => !a.alive)) {
      this.wave++;
      this._spawnWave(this.wave);
    }
  }

  _updateVIP(dt) {
    if (!this.vipEntity || !this.vipEntity.alive) return;
    this.vipEntity.angle += dt * 0.16;
    const x = Math.cos(this.vipEntity.angle) * 340;
    const z = Math.sin(this.vipEntity.angle) * 340;
    const nx = Math.cos(this.vipEntity.angle + 0.05) * 340;
    const nz = Math.sin(this.vipEntity.angle + 0.05) * 340;
    this.vipEntity.mesh.position.set(x, 188, z);
    this.vipEntity.mesh.lookAt(nx, 188, nz);
    this.vipEntity.mesh.rotateY(Math.PI);
  }

  _updateCheckpoints(dt) {
    if (this.checkpoints.length === 0 || !this.playerAlive) return;
    const cp = this.checkpoints[this.checkpointIndex];
    if (!cp) return;
    cp.mesh.rotation.y += dt * 1.1;
    if (this.player.mesh.position.distanceTo(cp.pos) < 52) {
      cp.cleared = true;
      cp.mat.color.setHex(0x34d399);
      cp.mat.emissive.setHex(0x059669);
      cp.mat.opacity = 0.25;
      this.audio?.playCheckpoint?.();
      this.checkpointIndex++;
      if (this.checkpointIndex >= this.checkpoints.length) {
        this.onMatchEnd?.({
          title: 'Patrol Complete',
          winner: 'ALL CHECKPOINTS CLEARED',
          summary: `Kills: ${this.kills} · Checkpoints: ${this.checkpoints.length}/${this.checkpoints.length}`
        });
      } else {
        const next = this.checkpoints[this.checkpointIndex];
        next.mat.color.setHex(0xfbbf24);
        next.mat.emissive.setHex(0xd97706);
        next.mat.emissiveIntensity = 1.25;
        next.mat.opacity = 0.95;
        this._setStatus(`CHECKPOINT ${this.checkpointIndex}/${this.checkpoints.length}`, 1.8);
      }
    }
  }

  _updateRemotePlayers(dt) {
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive) {
        rp.mesh.visible = false;
        continue;
      }
      rp.mesh.visible = true;
      rp.mesh.position.lerp(rp.targetPos, Math.min(1, dt * 11));
      rp.mesh.quaternion.slerp(rp.targetQuat, Math.min(1, dt * 11));
      if (rp.afterburner) rp.afterburner.scale.setScalar(0.85 + Math.random() * 0.25);

      if (rp.hp < rp.maxHp * 0.5) {
        rp.smokeAccum += dt;
        if (rp.smokeAccum > 0.09) {
          rp.smokeAccum = 0;
          this.spawnSmoke(rp.mesh.position, 2.0, 0x334155);
        }
      }
    }
  }

  _updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);

      let hit = b.life <= 0 || b.mesh.position.y < this.getGroundHeight(b.mesh.position.x, b.mesh.position.z);

      if (!hit) {
        for (const ai of this.aiEntities) {
          if (!ai.alive || ai.team === b.ownerTeam) continue;
          if (b.mesh.position.distanceTo(ai.mesh.position) < 9.5) {
            this._damageAI(ai, b.dmg, b.fromPlayer);
            hit = true;
            break;
          }
        }
      }

      if (!hit && this.vipEntity?.alive && b.ownerTeam === 'red' && b.mesh.position.distanceTo(this.vipEntity.mesh.position) < 13) {
        this.vipEntity.hp -= b.dmg;
        if (this.vipEntity.hp <= 0) {
          this.vipEntity.alive = false;
          this.vipEntity.mesh.visible = false;
          this.spawnExplosion(this.vipEntity.mesh.position, 2.2);
          this.onMatchEnd?.({ title: 'Escort Failed', winner: 'VIP-1 DESTROYED', summary: 'Red interceptors downed VIP-1.' });
        }
        hit = true;
      }

      if (!hit && !b.fromPlayer && this.playerAlive && b.ownerTeam !== this.team && b.mesh.position.distanceTo(this.player.mesh.position) < 7.5) {
        this.applyIncomingPvPHit(b.dmg, b.ownerId, 'Enemy AI');
        hit = true;
      }

      if (!hit && b.fromPlayer && this.isMultiplayer && this.network?.connected) {
        for (const rp of this.remotePlayers.values()) {
          if (!rp.alive || rp.team === this.team) continue;
          if (b.mesh.position.distanceTo(rp.mesh.position) < 11.5) {
            this.network.sendEvent({ type: 'hit', targetId: rp.id, dmg: b.dmg });
            this.audio?.playTone?.(1080, 0.035, 'triangle', 0.08, 0);
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        this.fxGroup.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }
  }

  _updateMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;

      m.smokeAccum += dt;
      if (m.smokeAccum >= 0.032) {
        m.smokeAccum = 0;
        this.spawnSmoke(m.mesh.position, m.decoyed ? 1.1 : 1.55, m.targetIsPlayer ? 0xfdba74 : 0xe2e8f0);
      }

      let goal = null;
      let isFromPlayer = m.ownerId === (this.network?.playerId || 'player');

      if (m.decoyed) {
        if (m.decoyFlare && m.decoyFlare.life > 0 && m.decoyFlare.mesh) {
          m.decoyPos = m.decoyFlare.mesh.position.clone();
        }
        goal = m.decoyPos;
      } else if (m.targetIsPlayer && this.playerAlive) {
        goal = this.player.mesh.position;
      } else if (m.target?.mesh && m.target.alive !== false) {
        goal = m.target.mesh.position;
        // Partial lead prediction for player missiles on crossing shots
        if (isFromPlayer && m.target.speed) {
          const dist = goal.distanceTo(m.mesh.position);
          const tti = Math.min(1.5, dist / Math.max(120, m.speed));
          const tFwd = _v1.set(0, 0, -1).applyQuaternion(m.target.mesh.quaternion).normalize();
          goal = goal.clone().addScaledVector(tFwd, m.target.speed * tti * 0.42);
        }
      }

      if (goal) {
        const toGoal = _v2.copy(goal).sub(m.mesh.position).normalize();
        const curDir = _v3.copy(m.vel).normalize();
        const steerRate = m.decoyed ? 7.5 : isFromPlayer ? 5.1 : 3.9;
        curDir.lerp(toGoal, Math.min(1, dt * steerRate)).normalize();
        m.vel.copy(curDir).multiplyScalar(m.speed);
        m.mesh.lookAt(m.mesh.position.clone().add(curDir));
      }

      m.mesh.position.addScaledVector(m.vel, dt);

      let remove = m.life <= 0 || m.mesh.position.y < this.getGroundHeight(m.mesh.position.x, m.mesh.position.z);
      let exploded = false;

      if (m.decoyed && m.decoyPos && m.mesh.position.distanceTo(m.decoyPos) < 20) {
        remove = true;
        exploded = true;
      }

      if (!remove && !m.isRemoteVisual && !m.decoyed) {
        if (m.targetIsPlayer && this.playerAlive && m.mesh.position.distanceTo(this.player.mesh.position) < 13) {
          this.applyIncomingPvPHit(m.dmg, m.ownerId, 'Enemy Missile');
          remove = true;
          exploded = true;
        } else if (m.target?.isAI && m.target.alive && m.mesh.position.distanceTo(m.target.mesh.position) < 15.5) {
          this._damageAI(m.target, m.dmg, isFromPlayer);
          remove = true;
          exploded = true;
        } else if (m.target?.isVIP && m.target.alive && m.mesh.position.distanceTo(m.target.mesh.position) < 18) {
          m.target.hp -= m.dmg;
          remove = true;
          exploded = true;
        } else if (m.target?.isRemote && this.isMultiplayer && this.network?.connected && m.target.alive && m.mesh.position.distanceTo(m.target.mesh.position) < 16.5) {
          this.network.sendEvent({ type: 'hit', targetId: m.target.id, dmg: m.dmg });
          this.network.sendEvent({ type: 'missile_end', missileId: m.missileId, targetId: m.target.id, exploded: true });
          remove = true;
          exploded = true;
        }
      }

      if (remove) {
        if (exploded) this.spawnExplosion(m.mesh.position, 0.95);
        if (!m.isRemoteVisual && m.target?.isRemote && !exploded && this.isMultiplayer && this.network?.connected) {
          this.network.sendEvent({ type: 'missile_end', missileId: m.missileId, targetId: m.target.id, exploded: false });
        }
        this.fxGroup.remove(m.mesh);
        this.missiles.splice(i, 1);
      }
    }
  }

  _updateFlares(dt) {
    for (let i = this.flaresList.length - 1; i >= 0; i--) {
      const f = this.flaresList[i];
      f.life -= dt;
      f.vel.y -= 18 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      f.smokeAccum += dt;
      if (f.smokeAccum >= 0.06) {
        f.smokeAccum = 0;
        this.spawnSmoke(f.mesh.position, 1.35, 0xfef08a);
      }
      if (f.life <= 0) {
        this.fxGroup.remove(f.mesh);
        this.flaresList.splice(i, 1);
      }
    }
  }

  _updateSmokeAndExplosions(dt) {
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.fxGroup.remove(s.mesh);
        s.mat.dispose();
        this.smokePuffs.splice(i, 1);
      } else {
        const k = s.life / s.maxLife;
        s.mat.opacity = 0.56 * k;
        s.mesh.scale.setScalar(s.scale * (1 + (1 - k) * 1.65));
      }
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life -= dt;
      if (ex.life <= 0) {
        this.fxGroup.remove(ex.core);
        this.fxGroup.remove(ex.shock);
        ex.coreMat.dispose();
        ex.shockMat.dispose();
        this.explosions.splice(i, 1);
      } else {
        const k = 1 - ex.life / ex.maxLife;
        ex.core.scale.setScalar(ex.scale * (3.5 + k * 24));
        ex.coreMat.opacity = Math.max(0, 1 - k * 1.35);
        ex.coreMat.color.setHex(k < 0.35 ? 0xfef08a : 0xf97316);

        ex.shock.scale.setScalar(ex.scale * (2 + k * 42));
        ex.shockMat.opacity = Math.max(0, 0.85 * (1 - k));
      }
    }
  }

  _damageAI(ai, dmg, byPlayer) {
    if (!ai.alive) return;
    ai.hp -= dmg;
    ai.justHitTimer = 1.65;
    if (byPlayer) this.audio?.playTone?.(1080, 0.035, 'triangle', 0.08, 0);
    if (ai.hp <= 0) {
      ai.alive = false;
      ai.respawnTimer = 6.5;
      ai.mesh.visible = false;
      this.spawnExplosion(ai.mesh.position, 1.55);

      if (byPlayer) {
        this.kills++;
        this.audio?.playKill?.();
        if (this.isMultiplayer && this.network?.connected) {
          this.network.sendEvent({ type: 'kill', victim: ai.name });
        } else {
          this.scores[this.team]++;
          this.onKillFeed?.(`${this.callsign} downed ${ai.name}`);
          this._checkSPWin();
        }
      } else {
        const scorer = ai.team === 'red' ? 'blue' : 'red';
        this.scores[scorer]++;
        this.onKillFeed?.(`${scorer.toUpperCase()} downed ${ai.name}`);
        this._checkSPWin();
      }
    }
  }

  _checkSPWin() {
    if (this.isMultiplayer) return;
    if (this.spMode === 'dogfight' && (this.scores.blue >= 3 || this.scores.red >= 3)) {
      this.onMatchEnd?.({
        title: 'Dogfight Complete',
        winner: this.scores.blue >= 3 ? 'VICTORY!' : 'DEFEAT',
        summary: `Kills: ${this.kills} · Deaths: ${this.deaths}`
      });
    } else if (this.spMode === 'air_superiority' && (this.scores.blue >= 15 || this.scores.red >= 15)) {
      this.onMatchEnd?.({
        title: 'Air Superiority Over',
        winner: this.scores.blue >= 15 ? 'BLUE SQUADRON WINS' : 'RED SQUADRON WINS',
        summary: `Your Kills: ${this.kills} · Deaths: ${this.deaths}`
      });
    }
  }

  _handleSingleplayerTimeUp() {
    if (this.spMode === 'escort') {
      this.onMatchEnd?.({
        title: 'Escort Complete',
        winner: 'VIP-1 ESCORTED SAFELY',
        summary: `Kills: ${this.kills} · Interceptors repelled.`
      });
    } else {
      const winner = this.scores.blue > this.scores.red ? 'BLUE TEAM WINS' : this.scores.red > this.scores.blue ? 'RED TEAM WINS' : 'DRAW';
      this.onMatchEnd?.({
        title: 'Time Expired',
        winner,
        summary: `Kills: ${this.kills} · Deaths: ${this.deaths}`
      });
    }
  }

  // =========================================================
  // PROGRESSIVE STICKY LOCK-ON (wider acquire, hold cone, grace timer)
  // =========================================================
  _updateLockOn(dt) {
    if (!this.player || !this.playerAlive) {
      this._resetLockState();
      this.onLockUpdate?.(null);
      return;
    }

    const fwd = _v1.set(0, 0, -1).applyQuaternion(this.player.mesh.quaternion).normalize();
    let best = null;
    let bestScore = -1;
    let heldCandidate = null;

    const consider = (entity) => {
      if (!entity || !entity.alive || entity.team === this.team || !entity.mesh) return;
      const toT = _v2.copy(entity.mesh.position).sub(this.player.mesh.position);
      const dist = toT.length();
      if (dist > MISSILE_DETECT_RANGE || dist < 12) return;
      toT.normalize();
      const dot = toT.dot(fwd);

      const isCurrent = entity.id === this.lockTargetId;
      const coneLimit = isCurrent ? MISSILE_HOLD_ANGLE : MISSILE_LOCK_ANGLE;
      if (dot < coneLimit) return;

      const inRange = dist <= MISSILE_LOCK_RANGE;
      const score = dot - (dist / (MISSILE_DETECT_RANGE * 2.4)) + (isCurrent ? 0.14 : 0) + (inRange ? 0.1 : 0);

      const candidate = {
        id: entity.id,
        mesh: entity.mesh,
        entity,
        dist: Math.round(dist),
        dot,
        inRange,
        isRemote: Boolean(entity.isRemote)
      };

      if (isCurrent) heldCandidate = candidate;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    };

    for (const ai of this.aiEntities) consider(ai);
    for (const rp of this.remotePlayers.values()) consider(rp);

    if (!best) {
      // Grace period so momentary flicks outside ±48° don't wipe lock immediately
      if (this.lockTargetId && this.lockGraceTimer > 0) {
        this.lockGraceTimer = Math.max(0, this.lockGraceTimer - dt);
        this.lockProgress = Math.max(0, this.lockProgress - dt * 0.65);
        this.lockedTarget = null;
        this.onLockUpdate?.(null);
        return;
      }
      this._resetLockState();
      this.onLockUpdate?.(null);
      return;
    }

    // Prefer keeping the tracked target cleanly inside the wider hold cone
    if (heldCandidate && heldCandidate.inRange && best.id !== heldCandidate.id && bestScore < (heldCandidate.dot - (heldCandidate.dist / (MISSILE_DETECT_RANGE * 2.4)) + 0.24)) {
      best = heldCandidate;
    }

    if (best.id !== this.lockTargetId) {
      this.lockTargetId = best.id;
      this.lockProgress = 0;
      this.prevLockedId = null;
    }

    if (best.inRange) {
      this.lockGraceTimer = MISSILE_LOCK_GRACE;
      // Faster lock when target is centered and closer
      const centerFactor = THREE.MathUtils.clamp((best.dot - MISSILE_LOCK_ANGLE) / (1 - MISSILE_LOCK_ANGLE), 0, 1);
      const distFactor = 1 - THREE.MathUtils.clamp(best.dist / MISSILE_LOCK_RANGE, 0, 1);
      const lockDuration = THREE.MathUtils.lerp(
        MISSILE_LOCK_TIME_EDGE,
        MISSILE_LOCK_TIME_CENTER,
        Math.min(1, centerFactor * 0.72 + distFactor * 0.38)
      );
      this.lockProgress = Math.min(1, this.lockProgress + dt / Math.max(0.14, lockDuration));
    } else {
      this.lockProgress = Math.max(0, this.lockProgress - dt * 1.4);
      this.lockGraceTimer = 0;
      this.prevLockedId = null;
    }

    const isLocked = best.inRange && this.lockProgress >= 1;
    const isLocking = best.inRange && !isLocked;

    this.lockedTarget = {
      id: best.id,
      mesh: best.mesh,
      entity: best.entity,
      dist: best.dist,
      inRange: best.inRange,
      locking: isLocking,
      locked: isLocked,
      progress: this.lockProgress,
      isRemote: best.isRemote
    };

    if (isLocked && best.id !== this.prevLockedId) {
      this.prevLockedId = best.id;
      this.audio?.playLock?.();
    }

    _v3.copy(best.mesh.position).project(this.camera);
    if (_v3.z > 1) {
      this.onLockUpdate?.(null);
      return;
    }
    const sx = (_v3.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-_v3.y * 0.5 + 0.5) * window.innerHeight;
    this.onLockUpdate?.({
      sx,
      sy,
      dist: best.dist,
      inRange: best.inRange,
      locking: isLocking,
      locked: isLocked,
      progress: this.lockProgress
    });
  }

  _updateCamera(dt) {
    if (!this.player) return;
    const mesh = this.player.mesh;
    const q = mesh.quaternion;

    const targetFov = 66 + this.player.throttle * 14 + (this.camMode === 2 ? 4 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 4.5));
      this.camera.updateProjectionMatrix();
    }

    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 2.8);
    const sx = (Math.random() - 0.5) * this.camShake * 1.1;
    const sy = (Math.random() - 0.5) * this.camShake * 1.1;

    if (this.camMode === 2) {
      const eye = mesh.position.clone().add(new THREE.Vector3(0, 1.35, -2.8).applyQuaternion(q));
      const look = mesh.position.clone().add(new THREE.Vector3(0, 1.1, -60).applyQuaternion(q));
      this.camera.position.copy(eye);
      this.camera.position.x += sx * 0.25;
      this.camera.position.y += sy * 0.25;
      this.camera.up.copy(new THREE.Vector3(0, 1, 0).applyQuaternion(q));
      this.camera.lookAt(look);
      mesh.visible = false;
      return;
    }

    mesh.visible = this.playerAlive;
    const dist = this.camMode === 1 ? 15.5 : 22.5;
    const height = this.camMode === 1 ? 4.4 : 6.4;

    const desiredPos = mesh.position.clone().add(new THREE.Vector3(0, height, dist).applyQuaternion(q));
    const groundY = Math.max(WATER_LEVEL, this.getGroundHeight(desiredPos.x, desiredPos.z));
    if (desiredPos.y < groundY + 4) desiredPos.y = groundY + 4;

    const desiredLook = mesh.position.clone().add(new THREE.Vector3(0, 1.2, -32).applyQuaternion(q));
    this.camPosSmooth.lerp(desiredPos, Math.min(1, dt * 8.5));
    this.camLookSmooth.lerp(desiredLook, Math.min(1, dt * 11));

    this.camera.position.set(this.camPosSmooth.x + sx, this.camPosSmooth.y + sy, this.camPosSmooth.z);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q).lerp(new THREE.Vector3(0, 1, 0), 0.55).normalize();
    this.camera.up.copy(up);
    this.camera.lookAt(this.camLookSmooth);
  }

  _emitHud() {
    if (!this.player) return;
    const fwd = _v1.set(0, 0, -1).applyQuaternion(this.player.mesh.quaternion).normalize();
    const hdg = Math.round(((Math.atan2(-fwd.x, -fwd.z) * 180) / Math.PI + 360) % 360);

    let incomingDist = Infinity;
    for (const m of this.missiles) {
      if (!m.targetIsPlayer || m.decoyed) continue;
      const d = m.mesh.position.distanceTo(this.player.mesh.position);
      if (d < incomingDist) incomingDist = d;
    }
    const incomingMissile = incomingDist < Infinity;
    if (incomingMissile) {
      const urgency = 1 - Math.min(1, incomingDist / 680);
      this.audio?.playMissileWarning?.(urgency);
    }

    let extra = '';
    if (this.spMode === 'survival') extra = `WAVE ${this.wave} · ${this.livesLeft}❤`;
    else if (this.spMode === 'patrol') extra = `CP ${this.checkpointIndex}/${this.checkpoints.length}`;
    else if (this.spMode === 'escort' && this.vipEntity) extra = `VIP ${Math.max(0, Math.round(this.vipEntity.hp))} HP`;

    const lb = [{ name: this.callsign, team: this.team, kills: this.kills }];
    for (const rp of this.remotePlayers.values()) {
      lb.push({ name: rp.name, team: rp.team, kills: rp.kills });
    }
    lb.sort((a, b) => b.kills - a.kills);

    this.onHudUpdate?.({
      speed: Math.round(this.player.speed * 1.94),
      alt: Math.max(0, Math.round(this.player.mesh.position.y * 3.28)),
      hdg,
      thr: Math.round(this.player.throttle * 100),
      hp: Math.round(this.playerHp),
      ammo: this.ammoBullets,
      missiles: this.ammoMissiles,
      flares: this.flares,
      scores: this.scores,
      extra,
      incomingMissile,
      incomingDist: incomingMissile ? Math.round(incomingDist) : 0,
      canFlare: this.flares > 0 && this.flareCooldown <= 0,
      status: this.statusText,
      time: this.timeLeft,
      leaderboard: lb.length > 0 ? lb.slice(0, 6) : null
    });
  }

  _renderRadar() {
    const ctx = this.radarCtx;
    if (!ctx || !this.player) return;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const rMax = cx - 4;
    const range = 1250;

    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66, 1]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rMax * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy - rMax); ctx.lineTo(cx, cy + rMax);
    ctx.moveTo(cx - rMax, cy); ctx.lineTo(cx + rMax, cy);
    ctx.stroke();

    const pPos = this.player.mesh.position;
    const fwd = _v1.set(0, 0, -1).applyQuaternion(this.player.mesh.quaternion);
    const yaw = Math.atan2(-fwd.x, -fwd.z);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const plot = (pos, color, size, shape = 'dot') => {
      const dx = pos.x - pPos.x;
      const dz = pos.z - pPos.z;
      const rx = (dx * cosY - dz * sinY) / range * rMax;
      const ry = (dx * sinY + dz * cosY) / range * rMax;
      const mag = Math.hypot(rx, ry);
      const px = mag > rMax - 4 ? cx + (rx / mag) * (rMax - 4) : cx + rx;
      const py = mag > rMax - 4 ? cy + (ry / mag) * (rMax - 4) : cy + ry;

      ctx.fillStyle = color;
      if (shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(px, py - size);
        ctx.lineTo(px + size, py);
        ctx.lineTo(px, py + size);
        ctx.lineTo(px - size, py);
        ctx.closePath();
        ctx.fill();
      } else if (shape === 'ring') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    for (const r of this.resupplyRings) if (r.cooldown <= 0) plot(r.pos, '#34d399', 4, 'ring');
    const cp = this.checkpoints[this.checkpointIndex];
    if (cp && !cp.cleared) plot(cp.pos, '#fbbf24', 5, 'ring');

    if (this.vipEntity?.alive) plot(this.vipEntity.mesh.position, '#fbbf24', 4.5, 'diamond');
    for (const ai of this.aiEntities) {
      if (!ai.alive) continue;
      plot(ai.mesh.position, ai.team === this.team ? '#38bdf8' : '#ef4444', 3.4);
    }
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive) continue;
      plot(rp.mesh.position, rp.team === this.team ? '#38bdf8' : '#f87171', 3.8);
    }

    const blink = (Math.floor(performance.now() / 120) % 2) === 0;
    for (const m of this.missiles) {
      if (!m.targetIsPlayer || m.decoyed) continue;
      plot(m.mesh.position, blink ? '#ffffff' : '#ef4444', 5.2, 'diamond');
    }

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5.5);
    ctx.lineTo(cx + 4, cy + 4);
    ctx.lineTo(cx, cy + 1.5);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.closePath();
    ctx.fill();
  }

  _getOrCreateMarker(id) {
    let entry = this.markerPool.get(id);
    if (entry) return entry;
    const el = document.createElement('div');
    el.className = 'plane-marker';
    const dot = document.createElement('span');
    dot.className = 'pm-dot';
    const nameEl = document.createElement('span');
    nameEl.className = 'pm-name';
    const distEl = document.createElement('span');
    distEl.className = 'pm-dist';
    el.appendChild(dot);
    el.appendChild(nameEl);
    el.appendChild(distEl);
    this.markerContainer.appendChild(el);
    entry = { el, nameEl, distEl, lastName: '', lastDist: '', lastCls: '', visible: true };
    this.markerPool.set(id, entry);
    return entry;
  }

  _getOrCreateArrow(id) {
    let entry = this.arrowPool.get(id);
    if (entry) return entry;
    const el = document.createElement('div');
    el.className = 'offscreen-arrow';
    const rotEl = document.createElement('span');
    rotEl.className = 'oa-rot';
    rotEl.innerHTML = ARROW_SVG;
    const labelEl = document.createElement('span');
    labelEl.className = 'oa-label';
    el.appendChild(rotEl);
    el.appendChild(labelEl);
    this.arrowContainer.appendChild(el);
    entry = { el, rotEl, labelEl, lastLabel: '', lastCls: '', visible: true };
    this.arrowPool.set(id, entry);
    return entry;
  }

  _renderPlaneMarkers() {
    if (!this.player) return;
    this._ensureMarkerContainers();

    const w = window.innerWidth;
    const h = window.innerHeight;
    const hw = w * 0.5;
    const hh = h * 0.5;
    const maxRx = Math.max(80, hw - 48);
    const maxRy = Math.max(80, hh - 64);

    const seenMarkers = new Set();
    const seenArrows = new Set();
    const invCam = this.camera.matrixWorldInverse;
    const pPos = this.player.mesh.position;

    const updateEntity = (id, mesh, name, roleCls) => {
      if (!mesh || !mesh.visible) return;
      const rawDist = mesh.position.distanceTo(pPos);
      if (rawDist < 10) return;

      const dispDist = rawDist > 250 ? `${Math.round(rawDist / 10) * 10}m` : `${Math.round(rawDist)}m`;

      _v2.copy(mesh.position).applyMatrix4(invCam);
      const inFront = _v2.z < -0.5;
      _v3.copy(mesh.position).project(this.camera);

      const onScreen = inFront && _v3.x >= -0.92 && _v3.x <= 0.92 && _v3.y >= -0.90 && _v3.y <= 0.90;

      if (onScreen && rawDist <= 1950) {
        seenMarkers.add(id);
        const tag = this._getOrCreateMarker(id);
        if (tag.lastCls !== roleCls) {
          tag.lastCls = roleCls;
          tag.el.className = `plane-marker ${roleCls}`;
        }
        if (tag.lastName !== name) {
          tag.lastName = name;
          tag.nameEl.textContent = name;
        }
        if (tag.lastDist !== dispDist) {
          tag.lastDist = dispDist;
          tag.distEl.textContent = dispDist;
        }

        _v1.copy(mesh.position);
        _v1.y += Math.min(20, 3.6 + rawDist * 0.014);
        _v1.project(this.camera);

        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        const alpha = rawDist > 1250 ? THREE.MathUtils.clamp(1 - (rawDist - 1250) / 850, 0.45, 1) : 1;

        if (!tag.visible) {
          tag.visible = true;
          tag.el.style.display = 'inline-flex';
        }
        tag.el.style.opacity = alpha.toFixed(2);
        tag.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      } else if (rawDist <= 2800) {
        seenArrows.add(id);
        const arrow = this._getOrCreateArrow(id);
        const isBehind = !inFront;
        const arrowCls = `offscreen-arrow ${roleCls}${isBehind ? ' behind' : ''}`;
        if (arrow.lastCls !== arrowCls) {
          arrow.lastCls = arrowCls;
          arrow.el.className = arrowCls;
        }

        const labelText = roleCls === 'vip' ? `VIP ${dispDist}` : dispDist;
        if (arrow.lastLabel !== labelText) {
          arrow.lastLabel = labelText;
          arrow.labelEl.textContent = labelText;
        }

        let dx = _v2.x;
        let dy = -_v2.y;
        const mag = Math.hypot(dx, dy);
        if (mag < 0.001) {
          dx = 0;
          dy = 1;
        } else {
          dx /= mag;
          dy /= mag;
        }

        const tx = Math.abs(dx) > 0.0001 ? maxRx / Math.abs(dx) : Infinity;
        const ty = Math.abs(dy) > 0.0001 ? maxRy / Math.abs(dy) : Infinity;
        const rayDist = Math.min(tx, ty);
        const ax = hw + dx * rayDist;
        const ay = hh + dy * rayDist;
        const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
        const scale = roleCls === 'enemy' && isBehind ? 1.12 : 1.0;

        const labelOffX = -dx * 28;
        const labelOffY = -dy * 20;

        if (!arrow.visible) {
          arrow.visible = true;
          arrow.el.style.display = 'flex';
        }
        arrow.el.style.opacity = rawDist > 2000 ? '0.68' : '0.95';
        arrow.el.style.transform = `translate3d(${ax.toFixed(1)}px, ${ay.toFixed(1)}px, 0) translate(-50%, -50%)`;
        arrow.rotEl.style.transform = `rotate(${deg.toFixed(1)}deg) scale(${scale})`;
        arrow.labelEl.style.transform = `translate(-50%, -50%) translate(${labelOffX.toFixed(1)}px, ${labelOffY.toFixed(1)}px)`;
      }
    };

    if (this.vipEntity?.alive) {
      updateEntity(this.vipEntity.id, this.vipEntity.mesh, 'VIP-1', 'vip');
    }
    for (const ai of this.aiEntities) {
      if (!ai.alive) continue;
      updateEntity(ai.id, ai.mesh, ai.name, ai.team === this.team ? 'ally' : 'enemy');
    }
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive) continue;
      updateEntity(rp.id, rp.mesh, rp.name, rp.team === this.team ? 'ally' : 'enemy');
    }

    for (const [id, entry] of this.markerPool) {
      if (!seenMarkers.has(id) && entry.visible) {
        entry.visible = false;
        entry.el.style.display = 'none';
      }
    }
    for (const [id, entry] of this.arrowPool) {
      if (!seenArrows.has(id) && entry.visible) {
        entry.visible = false;
        entry.el.style.display = 'none';
      }
    }
  }
}
