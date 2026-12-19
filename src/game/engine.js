import * as THREE from 'three';
import { AIRCRAFT } from '../config/aircraft.js';
import { MAPS } from '../config/maps.js';
import { buildFighterJet } from '../core/models.js';
import { FlightPhysics } from '../core/physics.js';
import { CombatSystem } from './combat.js';
import { updateAIJet } from './ai.js';

export class GameEngine {
  constructor(canvas, radarCanvas, audio) {
    this.canvas = canvas;
    this.radarCtx = radarCanvas.getContext('2d');
    this.audio = audio;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.5, 14000);
    this.combat = new CombatSystem(this.scene, audio);

    this.mode = 'menu'; // 'menu' | 'hangar' | 'playing'
    this.cameraMode = 0;
    this.arcade = true;
    this.keys = {};
    this.entities = [];
    this.resupplyRings = [];
    this.patrolWaypoints = [];
    this.patrolIndex = 0;
    this.vip = null;
    this.vipAngle = 0;
    this.lives = 3;

    this.player = null;
    this.physics = null;
    this.mapKey = 'mountain';
    this.spMode = 'dogfight';
    this.difficulty = 'medium';
    this.isMultiplayer = false;
    this.isPartyMatch = false;
    this.waitingForOpponent = false;
    this.frozenEnded = false;
    this.network = null;
    this.matchTime = 300;
    this.unlimitedTime = false;
    this.targetKills = 0;
    this.wave = 1;
    this.scores = { blue: 0, red: 0 };
    this.kills = 0;
    this.deaths = 0;

    this.fireCooldown = 0;
    this.missileCooldown = 0;
    this.flareCooldown = 0;
    this.netSendTimer = 0;
    this.smokeTimer = 0;
    this.shake = 0;
    this.lastLockBeep = 0;
    this.lastWarningBeep = 0;
    this.lockedTarget = null;
    this.showcase = null;
    this.showcaseAngle = 0.6;
    this.lastTime = performance.now();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && this.mode === 'playing') {
        e.preventDefault();
      }
      this.keys[e.code] = true;
      if (e.code === 'KeyC' && this.mode === 'playing') this.cameraMode = (this.cameraMode + 1) % 2;
      if (e.code === 'KeyG' && this.physics && this.player && this.player.alive && !this.player.autoTakeoff) {
        this.physics.gearDown = !this.physics.gearDown;
        const g = this.player.mesh.getObjectByName('gear');
        if (g) g.visible = this.physics.gearDown;
      }
      if (e.code === 'KeyX' && !e.repeat && this.mode === 'playing' && this.player?.alive) {
        this.deployFlares();
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    requestAnimationFrame((t) => this.loop(t));
  }

  getIncomingMissile() {
    if (!this.player || !this.player.alive) return null;
    let closest = null;
    let bestDist = Infinity;
    for (const m of this.combat.missiles) {
      if (m.target === this.player && m.life > 0) {
        const d = this.player.mesh.position.distanceTo(m.mesh.position);
        if (d < bestDist) {
          bestDist = d;
          closest = m;
        }
      }
    }
    return closest ? { missile: closest, dist: Math.round(bestDist) } : null;
  }

  deployFlares() {
    if (!this.player || !this.player.alive || this.player.autoTakeoff || this.frozenEnded) return;
    if (this.player.flares <= 0 || this.flareCooldown > 0) return;

    const incoming = this.getIncomingMissile();
    if (!incoming) {
      this.onKillFeed?.('No incoming missile — flares remain on standby');
      return;
    }

    this.player.flares--;
    this.flareCooldown = 3.0;
    this.audio.playFlare();
    for (let i = 0; i < 8; i++) {
      this.combat.spawnSmoke(
        this.player.mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, -2, (Math.random() - 0.5) * 16)),
        1.35,
        0xfef08a
      );
    }
    for (const m of this.combat.missiles) {
      if (m.target === this.player) m.target = null;
    }
    this.onKillFeed?.('Flares deployed — missile defeated');
  }

  showMenuBackdrop(spec, livery) {
    this.mode = 'menu';
    this.audio.stopEngineSound();
    this.clearScene();
    this.player = null;
    this.lockedTarget = null;
    const markers = document.getElementById('plane-markers');
    if (markers) markers.innerHTML = '';

    this.scene.background = new THREE.Color(0x0b1118);
    this.scene.fog = new THREE.FogExp2(0x0b1118, 0.015);

    const key = new THREE.DirectionalLight(0xfde6c4, 2.2);
    key.position.set(16, 22, 18);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x6b9bd1, 1.15);
    rim.position.set(-18, 10, -14);
    this.scene.add(rim);

    this.scene.add(new THREE.HemisphereLight(0x8fa8c2, 0x111821, 0.75));

    // Matte tarmac reflection grid floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ color: 0x0f151d, roughness: 0.85, metalness: 0.15 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3.8;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(110, 32, 0x263140, 0x18202b);
    grid.position.y = -3.76;
    this.scene.add(grid);

    const mesh = buildFighterJet(spec, livery);
    mesh.position.set(5.5, 0.2, 0);
    mesh.rotation.set(0.06, -0.55, -0.14);
    this.scene.add(mesh);
    this.showcase = mesh;
  }

  stopGame() {
    this.mode = 'menu';
    this.frozenEnded = false;
    this.waitingForOpponent = false;
    this.audio.stopEngineSound();
    this.clearScene();
    this.player = null;
    this.lockedTarget = null;
    const markers = document.getElementById('plane-markers');
    if (markers) markers.innerHTML = '';
  }

  showShowcaseJet(spec, livery) {
    this.mode = 'hangar';
    this.audio.stopEngineSound();
    this.setupEnvironment(this.mapKey);
    const mesh = buildFighterJet(spec, livery);
    mesh.position.set(0, 220, 0);
    this.scene.add(mesh);
    this.showcase = mesh;
  }

  attachHealthBar(mesh) {
    const group = new THREE.Group();
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 1.4),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(10.2, 0.9),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    fill.position.z = 0.05;
    fill.name = 'hpFill';
    group.add(bg, fill);
    group.position.set(0, 6.8, 0);
    group.name = 'hpBar';
    mesh.add(group);
  }

  updateHealthBar(entity) {
    const bar = entity.mesh.getObjectByName('hpBar');
    if (!bar) return;
    bar.lookAt(this.camera.position);
    const fill = bar.getObjectByName('hpFill');
    if (!fill) return;
    const maxHp = entity.maxHp || entity.spec?.hp || 100;
    const pct = Math.max(0.01, Math.min(1, entity.hp / maxHp));
    fill.scale.x = pct;
    fill.position.x = -(1 - pct) * 5.1;
    fill.material.color.setHex(pct > 0.55 ? 0x22c55e : pct > 0.28 ? 0xfacc15 : 0xef4444);
  }

  getGroundHeight(x, z) {
    const m = MAPS[this.mapKey] || MAPS.mountain;
    const h =
      Math.sin(x * 0.001) * Math.cos(z * 0.001) * 180 +
      Math.sin(x * 0.0025 + 1.1) * 65 +
      Math.cos(z * 0.0021 - 0.7) * 55 +
      Math.sin((x + z) * 0.0005) * 120;
    const dist = Math.hypot(x, z);
    const blend = Math.min(1, Math.max(0, (dist - 360) / 520));
    return Math.max(0, h * blend * m.heightScale + 20);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  setQuality(level) {
    this.renderer.setPixelRatio(level === 'low' ? 0.75 : level === 'high' ? Math.min(window.devicePixelRatio, 2) : 1.0);
  }

  clearScene() {
    while (this.scene.children.length > 0) this.scene.remove(this.scene.children[0]);
    this.entities = [];
    this.resupplyRings = [];
    this.patrolWaypoints = [];
    this.vip = null;
    this.combat.bullets = [];
    this.combat.missiles = [];
    this.combat.explosions = [];
    this.combat.smokePuffs = [];
  }

  setupEnvironment(mapKey) {
    this.clearScene();
    this.mapKey = mapKey;
    const m = MAPS[mapKey] || MAPS.mountain;

    this.scene.background = new THREE.Color(m.sky);
    this.scene.fog = new THREE.FogExp2(m.fog, 0.000055);

    const sun = new THREE.DirectionalLight(0xfffbeb, 2.2);
    sun.position.set(1000, 1800, 700);
    this.scene.add(sun);
    this.scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x4d7c0f, 1.08));

    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(140, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    sunDisc.position.set(2200, 2600, -3200);
    this.scene.add(sunDisc);

    // Terrain
    const geo = new THREE.PlaneGeometry(9000, 9000, 100, 100);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const cLow = new THREE.Color(m.groundLow), cMid = new THREE.Color(m.groundMid), cHigh = new THREE.Color(m.groundHigh);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const y = this.getGroundHeight(x, z);
      pos.setY(i, y);
      let c = cLow.clone();
      if (y > 240) c.lerp(cHigh, Math.min(1, (y - 240) / 130));
      else if (y > 110) c.lerp(cMid, (y - 110) / 130);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));

    // Runway
    const runway = new THREE.Mesh(new THREE.BoxGeometry(46, 2, 680), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }));
    runway.position.set(0, 21, 0);
    this.scene.add(runway);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let z = -300; z <= 300; z += 45) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.2, 22), stripeMat);
      st.position.set(0, 21.1, z);
      this.scene.add(st);
    }

    // Hangars & Tower
    const bMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.6 });
    for (let i = 0; i < 6; i++) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(48, 18, 36), bMat);
      h.position.set(74, 29, -220 + i * 80);
      this.scene.add(h);
      const r = new THREE.Mesh(new THREE.BoxGeometry(50, 4, 38), roofMat);
      r.position.set(74, 40, -220 + i * 80);
      this.scene.add(r);
    }
    const tower = new THREE.Mesh(new THREE.BoxGeometry(16, 68, 16), bMat);
    tower.position.set(-56, 54, -40);
    this.scene.add(tower);

    // Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x713f12 });
    const leafMat = new THREE.MeshStandardMaterial({ color: m.tree });
    for (let i = 0; i < 120; i++) {
      const tx = (Math.random() - 0.5) * 4200;
      const tz = (Math.random() - 0.5) * 4200;
      if (Math.hypot(tx, tz) < 380) continue;
      const ty = this.getGroundHeight(tx, tz);
      if (ty > 220) continue;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3, 14, 6), trunkMat);
      trunk.position.y = 7;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(12, 32, 6), leafMat);
      crown.position.y = 26;
      tree.add(trunk, crown);
      tree.position.set(tx, ty, tz);
      this.scene.add(tree);
    }

    // Clouds
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78 });
    for (let i = 0; i < 36; i++) {
      const cloud = new THREE.Mesh(new THREE.BoxGeometry(210 + Math.random() * 200, 26, 130 + Math.random() * 140), cloudMat);
      cloud.position.set((Math.random() - 0.5) * 7000, 720 + Math.random() * 440, (Math.random() - 0.5) * 7000);
      this.scene.add(cloud);
    }

    // Balanced Green Resupply Rings (~1,200m from base: not too close, not too far)
    const ringGeo = new THREE.TorusGeometry(30, 2.5, 10, 28);
    const ringSpots = [
      [-880, -820, 175, 0.2],
      [920, -760, 220, -0.25],
      [-780, 940, 165, 0.3],
      [900, 860, 210, -0.2]
    ];
    ringSpots.forEach(([x, z, clearance, tilt]) => {
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.92 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(x, this.getGroundHeight(x, z) + clearance, z);
      ring.rotation.z = tilt;
      this.scene.add(ring);
      this.resupplyRings.push({ mesh: ring, cooldown: 0 });
    });
  }

  respawnOnRunway(entity, queueOffset = 0, facingSouth = false) {
    entity.hp = entity.maxHp;
    entity.alive = true;
    entity.mesh.visible = true;
    entity.ammo = entity.maxAmmo ?? 600;
    entity.missiles = entity.maxMissiles ?? 6;
    entity.flares = 4;

    if (facingSouth) {
      entity.mesh.position.set(0, 25, -240 - queueOffset * 34);
      entity.mesh.rotation.set(0, Math.PI, 0, 'YXZ');
      entity.takeoffDir = 1;
    } else {
      entity.mesh.position.set(0, 25, 250 + queueOffset * 34);
      entity.mesh.rotation.set(0, 0, 0, 'YXZ');
      entity.takeoffDir = -1;
    }
    entity.autoTakeoff = true;
    entity.takeoffTimer = 0;
    entity.invincibleTimer = 5.0;

    for (const m of this.combat.missiles) {
      if (m.target === entity) m.target = null;
    }

    if (entity.id === 'player' && this.physics) {
      this.physics.gearDown = true;
      this.physics.speed = 18;
      this.physics.throttle = 0.65;
    }
    const g = entity.mesh.getObjectByName('gear');
    if (g) g.visible = true;
  }

  startMatch({
    aircraftSpec,
    livery,
    mapKey,
    spMode = 'dogfight',
    difficulty = 'medium',
    isMultiplayer = false,
    isPartyMatch = false,
    aiEnabled = true,
    aiCount = 2,
    network = null,
    team = 'blue',
    callsign = 'You',
    queueIndex = 0,
    targetKills = 0,
    roundEndsAt = 0,
    waitingForOpponent = false,
    remotePlayers = []
  }) {
    this.mode = 'playing';
    this.isMultiplayer = isMultiplayer;
    this.isPartyMatch = isPartyMatch;
    this.waitingForOpponent = waitingForOpponent;
    this.frozenEnded = false;
    this.network = network;
    this.spMode = spMode;
    this.difficulty = difficulty;
    this.wave = 1;
    this.lives = 3;
    this.patrolIndex = 0;
    this.scores = { blue: 0, red: 0 };
    this.kills = 0;
    this.deaths = 0;
    this.vipAngle = 0;

    // Mode-specific timers and win targets
    this.unlimitedTime = spMode === 'free_flight' || (spMode === 'survival' && !isMultiplayer) || (spMode === 'patrol' && !isMultiplayer);
    if (roundEndsAt > 0) {
      this.matchTime = Math.max(0, (roundEndsAt - Date.now()) / 1000);
    } else if (spMode === 'dogfight' || spMode === 'escort') {
      this.matchTime = 180;
    } else {
      this.matchTime = 300;
    }

    this.targetKills = targetKills || (spMode === 'dogfight' ? 3 : spMode === 'air_superiority' ? 10 : 0);

    this.audio.stopMenuMusic();
    this.audio.init();
    this.setupEnvironment(mapKey);

    const mesh = buildFighterJet(aircraftSpec, livery);
    this.attachHealthBar(mesh);
    this.scene.add(mesh);

    this.player = {
      id: 'player',
      name: callsign,
      mesh,
      team,
      alive: true,
      hp: aircraftSpec.hp,
      maxHp: aircraftSpec.hp,
      ammo: aircraftSpec.ammo,
      maxAmmo: aircraftSpec.ammo,
      missiles: aircraftSpec.missiles,
      maxMissiles: aircraftSpec.missiles,
      flares: 4,
      spec: aircraftSpec,
      kills: 0,
      deaths: 0
    };
    this.physics = new FlightPhysics(aircraftSpec);
    this.respawnOnRunway(this.player, queueIndex, isMultiplayer && spMode === 'dogfight' && team === 'red');

    // Add already-present remote players
    remotePlayers.forEach(p => this.syncRemotePlayer(p));

    // Spawn AI based strictly on mode (Singleplayer or Party with AI enabled)
    if (!isMultiplayer && spMode !== 'free_flight') {
      this.setupSingleplayerMode(spMode);
    } else if (isPartyMatch && aiEnabled && spMode !== 'free_flight') {
      this.setupPartyAI(spMode, aiCount);
    }
  }

  setupSingleplayerMode(spMode) {
    if (spMode === 'dogfight') {
      // STRICTLY 2 PLANES TOTAL: You vs 1 Ace Enemy
      this.spawnAI('red', 0, false);
    } else if (spMode === 'air_superiority') {
      // 4v4 Team Battle: You + 3 wingmen vs 4 enemies
      for (let i = 0; i < 4; i++) this.spawnAI('red', i, false);
      for (let i = 0; i < 3; i++) this.spawnAI('blue', 100 + i, false);
    } else if (spMode === 'survival') {
      // Wave 1: 2 enemies solo
      for (let i = 0; i < 2; i++) this.spawnAI('red', i, false);
    } else if (spMode === 'escort') {
      // 1 friendly VIP jet circling the valley + 3 interceptors
      this.spawnVIP();
      for (let i = 0; i < 3; i++) this.spawnAI('red', i, false);
    } else if (spMode === 'patrol') {
      this.setupPatrolWaypoints();
      for (let i = 0; i < 2; i++) this.spawnAI('red', i, false);
    }
  }

  setupPartyAI(mode, aiCount) {
    const count = Math.max(0, Math.min(8, Number(aiCount) || 2));
    if (mode === 'escort') {
      this.spawnVIP();
    }
    if (mode === 'dogfight') {
      if (count >= 1) this.spawnAI('red', 0, false);
    } else if (mode === 'air_superiority' || mode === 'team_battle') {
      const redCount = Math.ceil(count / 2);
      const blueCount = Math.floor(count / 2);
      for (let i = 0; i < redCount; i++) this.spawnAI('red', i, false);
      for (let i = 0; i < blueCount; i++) this.spawnAI('blue', 100 + i, false);
    } else {
      for (let i = 0; i < count; i++) this.spawnAI('red', i, false);
    }
  }

  spawnVIP() {
    const spec = AIRCRAFT[AIRCRAFT.length - 1] || AIRCRAFT[0];
    const mesh = buildFighterJet(spec, 'steel');
    mesh.scale.set(1.35, 1.35, 1.35);
    this.attachHealthBar(mesh);
    mesh.position.set(1050, 250, 0);
    this.scene.add(mesh);
    this.vip = {
      id: 'vip_lead',
      name: 'VIP-1',
      isVIP: true,
      team: 'blue',
      mesh,
      hp: 350,
      maxHp: 350,
      alive: true,
      spec,
      kills: 0
    };
    this.entities.push(this.vip);
  }

  setupPatrolWaypoints() {
    const spots = [
      [0, -1100, 190],
      [1150, -900, 230],
      [1200, 950, 200],
      [-1050, 1000, 220],
      [-1250, -700, 210]
    ];
    const wpGeo = new THREE.TorusGeometry(42, 3.6, 10, 32);
    spots.forEach(([x, z, clear], i) => {
      const wpMat = new THREE.MeshBasicMaterial({ color: 0xe8a838, transparent: true, opacity: i === 0 ? 0.95 : 0 });
      const mesh = new THREE.Mesh(wpGeo, wpMat);
      mesh.position.set(x, this.getGroundHeight(x, z) + clear, z);
      mesh.visible = i === 0;
      this.scene.add(mesh);
      this.patrolWaypoints.push({ mesh, cleared: false });
    });
  }

  spawnAI(team, idx, fromRunway = false) {
    const spec = AIRCRAFT[idx % AIRCRAFT.length];
    const mesh = buildFighterJet(spec, team === 'red' ? 'crimson' : 'steel');
    this.attachHealthBar(mesh);
    this.scene.add(mesh);
    const ai = {
      id: `ai_${team}_${Date.now()}_${idx}`,
      name: team === 'red' ? `ACE-${(idx % 9) + 1}` : `WING-${(idx % 9) + 1}`,
      isAI: true,
      team,
      mesh,
      hp: spec.hp,
      maxHp: spec.hp,
      alive: true,
      spec,
      kills: 0,
      autoTakeoff: false,
      takeoffTimer: 0,
      takeoffDir: team === 'red' ? 1 : -1
    };

    if (fromRunway) {
      this.respawnOnRunway(ai, idx % 3, team === 'red');
    } else {
      const zBase = team === 'red' ? -720 : 620;
      ai.mesh.position.set((Math.random() - 0.5) * 900, 240 + Math.random() * 140, zBase + (Math.random() - 0.5) * 350);
      ai.mesh.rotation.set(0, team === 'red' ? Math.PI : 0, 0, 'YXZ');
    }
    this.entities.push(ai);
  }

  syncRemotePlayer(p) {
    if (!p?.id || p.id === this.network?.playerId) return;
    let existing = this.entities.find(e => e.id === p.id);
    if (!existing) {
      const spec = AIRCRAFT.find(a => a.id === p.aircraft) || AIRCRAFT[0];
      const mesh = buildFighterJet(spec, p.team === 'red' ? 'crimson' : 'steel');
      this.attachHealthBar(mesh);
      this.scene.add(mesh);
      existing = {
        id: p.id,
        name: p.name || 'Pilot',
        team: p.team || 'red',
        aircraft: p.aircraft,
        mesh,
        hp: typeof p.hp === 'number' ? p.hp : spec.hp,
        maxHp: spec.hp,
        alive: p.alive !== false,
        shield: Boolean(p.shield),
        isRemote: true,
        kills: p.kills || 0,
        deaths: p.deaths || 0
      };
      this.entities.push(existing);
    }
    if (p.p) existing.mesh.position.set(p.p[0], p.p[1], p.p[2]);
    if (p.q) existing.mesh.quaternion.set(p.q[0], p.q[1], p.q[2], p.q[3]);
    if (typeof p.hp === 'number') existing.hp = p.hp;
    if (typeof p.alive === 'boolean') {
      existing.alive = p.alive;
      existing.mesh.visible = p.alive;
    }
    if (typeof p.shield === 'boolean') existing.shield = p.shield;
    if (typeof p.kills === 'number') existing.kills = p.kills;
    if (typeof p.deaths === 'number') existing.deaths = p.deaths;
    if (p.team) existing.team = p.team;
  }

  removeRemotePlayer(id) {
    const idx = this.entities.findIndex(e => e.id === id);
    if (idx !== -1) {
      this.scene.remove(this.entities[idx].mesh);
      this.entities.splice(idx, 1);
    }
  }

  applyIncomingDamage({ ownerId, ownerName, dmg, weapon }) {
    if (!this.player || !this.player.alive || this.frozenEnded || this.player.invincibleTimer > 0) return;
    this.player.hp -= dmg;
    this.shake = Math.max(this.shake, weapon === 'missile' ? 1.1 : 0.35);
    this.onKillFeed?.(`Hit by ${ownerName || 'Enemy'} (${weapon})`);
    if (this.player.hp <= 0) {
      this.handlePlayerDeath(ownerId, weapon);
    }
  }

  handlePlayerDeath(killerId = null, cause = 'combat') {
    if (!this.player || !this.player.alive) return;
    this.player.alive = false;
    this.player.hp = 0;
    this.player.mesh.visible = false;
    this.shake = 1.6;
    this.deaths++;
    this.player.deaths = this.deaths;
    this.combat.spawnExplosion(this.player.mesh.position, 3.0);

    if (this.isMultiplayer && this.network?.connected) {
      this.network.sendEvent({ type: 'died', killerId, cause });
    } else {
      const opp = this.player.team === 'blue' ? 'red' : 'blue';
      if (this.spMode !== 'free_flight') this.scores[opp]++;
    }

    if (!this.isMultiplayer && this.spMode === 'survival') {
      this.lives--;
      this.onKillFeed?.(this.lives > 0 ? `Downed — ${this.lives} lives left` : 'Out of lives');
      if (this.lives <= 0) {
        this.finishSingleplayer(false, `SURVIVED TO WAVE ${this.wave}`);
        return;
      }
    } else if (!this.isMultiplayer && this.spMode === 'dogfight' && this.scores.red >= this.targetKills) {
      this.finishSingleplayer(false, 'ACE-1 WON THE DUEL');
      return;
    } else {
      this.onKillFeed?.(cause === 'crash' ? 'Crashed — returning to runway' : 'Shot down — respawning on runway');
    }

    setTimeout(() => {
      if (this.mode === 'playing' && !this.frozenEnded && this.player) {
        const facingSouth = this.isMultiplayer && this.spMode === 'dogfight' && this.player.team === 'red';
        this.respawnOnRunway(this.player, 0, facingSouth);
      }
    }, 2200);
  }

  finishSingleplayer(won, subtitle) {
    this.frozenEnded = true;
    this.audio.stopEngineSound();
    const leaderboard = [
      { name: this.player.name, team: this.player.team, kills: this.kills, deaths: this.deaths },
      ...this.entities
        .filter(e => !e.isVIP)
        .map(e => ({ name: e.name, team: e.team, kills: e.kills || 0, deaths: e.deaths || 0 }))
    ].sort((a, b) => (b.kills - a.kills) || (a.deaths - b.deaths));

    this.onMatchEnd?.({
      winner: won ? this.player.team : 'red',
      winnerLabel: won ? 'VICTORY' : 'DEFEAT',
      subtitle,
      scores: { ...this.scores },
      leaderboard,
      isMultiplayer: false
    });
  }

  renderPlaneMarkers() {
    const container = document.getElementById('plane-markers');
    if (!container || !this.player) return;
    const w = window.innerWidth, h = window.innerHeight;
    let html = '';

    for (const e of this.entities) {
      if (!e.alive) continue;
      const dist = Math.round(this.player.mesh.position.distanceTo(e.mesh.position));
      const proj = e.mesh.position.clone().project(this.camera);
      let sx = (proj.x * 0.5 + 0.5) * w;
      let sy = (-proj.y * 0.5 + 0.5) * h;

      if (proj.z >= 1) {
        sx = w - sx;
        sy = h - 46;
      }
      sx = Math.max(26, Math.min(w - 26, sx));
      sy = Math.max(58, Math.min(h - 68, sy));

      const cls = e.isVIP ? 'vip' : e.team === this.player.team ? 'ally' : '';
      html += `<div class="plane-marker ${cls}" style="left:${sx}px;top:${sy}px"><div class="diamond"></div><span>${e.name} ${dist}m</span></div>`;
    }

    // Active Patrol waypoint marker
    if (this.spMode === 'patrol' && this.patrolWaypoints[this.patrolIndex]) {
      const wp = this.patrolWaypoints[this.patrolIndex];
      const dist = Math.round(this.player.mesh.position.distanceTo(wp.mesh.position));
      const proj = wp.mesh.position.clone().project(this.camera);
      let sx = (proj.x * 0.5 + 0.5) * w;
      let sy = (-proj.y * 0.5 + 0.5) * h;
      if (proj.z >= 1) {
        sx = w - sx;
        sy = h - 46;
      }
      sx = Math.max(26, Math.min(w - 26, sx));
      sy = Math.max(58, Math.min(h - 68, sy));
      html += `<div class="plane-marker waypoint" style="left:${sx}px;top:${sy}px"><div class="diamond"></div><span>WP ${this.patrolIndex + 1} · ${dist}m</span></div>`;
    }

    container.innerHTML = html;
  }

  updateLockOn() {
    this.lockedTarget = null;
    if (!this.player || !this.player.alive) {
      this.onLockUpdate?.(null);
      return;
    }
    const maxRange = 1400;
    const w = window.innerWidth, h = window.innerHeight;
    const boxHalf = 110;
    let bestScreenTarget = null;
    let bestDist = Infinity;

    for (const e of this.entities) {
      if (!e.alive || e.team === this.player.team) continue;
      const dist = this.player.mesh.position.distanceTo(e.mesh.position);
      const proj = e.mesh.position.clone().project(this.camera);
      if (proj.z >= 1) continue;
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;
      const inBox = Math.abs(sx - w / 2) <= boxHalf && Math.abs(sy - h / 2) <= boxHalf;
      if (inBox && dist < bestDist) {
        bestDist = dist;
        const locked = dist <= maxRange;
        bestScreenTarget = { entity: e, sx, sy, dist: Math.round(dist), locked };
        if (locked) this.lockedTarget = e;
      }
    }

    if (bestScreenTarget?.locked && performance.now() - this.lastLockBeep > 550) {
      this.lastLockBeep = performance.now();
      this.audio.playLock();
    }
    this.onLockUpdate?.(bestScreenTarget);
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.mode === 'menu' && this.showcase) {
      this.showcaseAngle += dt * 0.14;
      this.showcase.rotation.y = -0.55 + Math.sin(this.showcaseAngle) * 0.35;
      this.showcase.position.y = 0.2 + Math.sin(this.showcaseAngle * 2.1) * 0.25;
      this.camera.position.set(1.2, 4.2, 19.5);
      this.camera.lookAt(2.8, 0.2, 0);
      this.audio.updateEngine(0, false);
    } else if (this.mode === 'hangar' && this.showcase) {
      this.showcase.rotation.y += dt * 0.45;
      this.camera.position.set(0, 224, 19);
      this.camera.lookAt(0, 220, 0);
      this.audio.updateEngine(0, false);
    } else if (this.mode === 'playing' && this.player) {
      this.updatePlay(dt);
    }

    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame((t) => this.loop(t));
  }

  updatePlay(dt) {
    if (this.frozenEnded) {
      this.audio.updateEngine(0, false);
      return;
    }

    // Countdown timer
    if (!this.waitingForOpponent && !this.unlimitedTime) {
      this.matchTime = Math.max(0, this.matchTime - dt);
      if (this.matchTime === 0 && !this.isMultiplayer) {
        if (this.spMode === 'escort') {
          this.finishSingleplayer(Boolean(this.vip?.alive), this.vip?.alive ? 'VIP-1 ESCORTED SAFELY' : 'VIP-1 LOST');
        } else {
          const won = this.scores.blue >= this.scores.red;
          this.finishSingleplayer(won, 'TIME EXPIRED');
        }
        return;
      }
    }

    this.flareCooldown = Math.max(0, this.flareCooldown - dt);
    this.shake = Math.max(0, this.shake - dt * 4);
    if (this.player.invincibleTimer > 0) this.player.invincibleTimer = Math.max(0, this.player.invincibleTimer - dt);

    // Resupply rings (radius 30, pickup 36, cooldown 16s)
    for (const r of this.resupplyRings) {
      r.mesh.rotation.y += dt * 1.4;
      r.cooldown = Math.max(0, r.cooldown - dt);
      r.mesh.material.opacity = r.cooldown > 0 ? 0.2 : 0.92;
      r.mesh.material.color.setHex(r.cooldown > 0 ? 0x64748b : 0x22c55e);

      if (this.player.alive && r.cooldown === 0 && this.player.mesh.position.distanceTo(r.mesh.position) < 36) {
        this.player.hp = this.player.maxHp;
        this.player.ammo = this.player.maxAmmo;
        this.player.missiles = this.player.maxMissiles;
        this.player.flares = 4;
        r.cooldown = 16;
        this.audio.playRing();
        this.onKillFeed?.('Resupplied — hull, ammo, missiles, and flares restored');
      }
    }

    // VIP escort loop
    if (this.vip && this.vip.alive) {
      this.vipAngle += dt * 0.11;
      const vx = Math.cos(this.vipAngle) * 1050;
      const vz = Math.sin(this.vipAngle) * 1050;
      const vy = this.getGroundHeight(vx, vz) + 195;
      const tx = -Math.sin(this.vipAngle);
      const tz = Math.cos(this.vipAngle);
      this.vip.mesh.position.set(vx, vy, vz);
      this.vip.mesh.lookAt(vx - tx * 100, vy, vz - tz * 100);
    }

    // Patrol checkpoints
    if (this.spMode === 'patrol' && this.patrolWaypoints[this.patrolIndex]) {
      const active = this.patrolWaypoints[this.patrolIndex];
      active.mesh.rotation.y += dt * 1.8;
      if (this.player.alive && this.player.mesh.position.distanceTo(active.mesh.position) < 58) {
        active.cleared = true;
        active.mesh.visible = false;
        this.patrolIndex++;
        this.audio.playRing();
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
        this.player.missiles = Math.min(this.player.maxMissiles, this.player.missiles + 1);
        this.scores.blue++;
        if (this.patrolIndex >= this.patrolWaypoints.length) {
          this.finishSingleplayer(true, 'ALL 5 PATROL WAYPOINTS CLEARED');
          return;
        }
        this.patrolWaypoints[this.patrolIndex].mesh.visible = true;
        this.patrolWaypoints[this.patrolIndex].mesh.material.opacity = 0.95;
        this.spawnAI('red', this.patrolIndex * 2 + 20, true);
        this.onKillFeed?.(`Checkpoint cleared — proceed to WP ${this.patrolIndex + 1}/5`);
      }
    }

    // Player movement / waiting / crash freeze / auto-takeoff
    if (!this.player.alive || this.waitingForOpponent) {
      this.audio.updateEngine(0, false);
    } else if (this.player.autoTakeoff) {
      this.player.takeoffTimer += dt;
      const spd = 28 + this.player.takeoffTimer * 42;
      this.physics.speed = spd;
      const dir = this.player.takeoffDir || -1;
      this.player.mesh.position.z += dir * spd * dt;
      if (this.player.takeoffTimer > 1.8) {
        this.player.mesh.position.y += (this.player.takeoffTimer - 1.8) * 32 * dt;
        const pitch = Math.min(0.18, (this.player.takeoffTimer - 1.8) * 0.14);
        this.player.mesh.rotation.set(pitch, dir === 1 ? Math.PI : 0, 0, 'YXZ');
      }
      if (this.player.mesh.position.y >= 95) {
        this.player.autoTakeoff = false;
        this.physics.gearDown = false;
        const g = this.player.mesh.getObjectByName('gear');
        if (g) g.visible = false;
        this.onKillFeed?.('Airborne — weapons free');
      }
      this.audio.updateEngine(0.75, true);
    } else {
      const rollInput = (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) - (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0);
      const input = {
        pitch: (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) - (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0),
        roll: rollInput,
        yaw: ((this.keys['KeyQ'] ? 1 : 0) - (this.keys['KeyE'] ? 1 : 0)) + (this.arcade ? rollInput * 0.85 : 0),
        thrust: this.keys['ShiftLeft'] || this.keys['ShiftRight'],
        brake: this.keys['ControlLeft'] || this.keys['ControlRight']
      };
      this.physics.update(this.player.mesh, input, dt, this.arcade);
      this.audio.updateEngine(this.physics.throttle, true);

      const groundY = this.getGroundHeight(this.player.mesh.position.x, this.player.mesh.position.z);
      if (this.player.mesh.position.y <= groundY + 2 && this.player.invincibleTimer <= 0) {
        this.handlePlayerDeath(null, 'crash');
      }
    }

    // Dynamic FOV + afterburner
    const targetFov = 64 + Math.max(0, this.physics.throttle - 0.5) * 18;
    this.camera.fov += (targetFov - this.camera.fov) * dt * 4;
    this.camera.updateProjectionMatrix();
    const ab = this.player.mesh.getObjectByName('afterburner');
    if (ab) ab.scale.set(1, 1, 0.55 + this.physics.throttle * 1.4);

    this.updateLockOn();
    this.renderPlaneMarkers();

    // Weapons
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    if (this.player.alive && !this.player.autoTakeoff && !this.waitingForOpponent) {
      if (this.keys['Space'] && this.fireCooldown === 0 && this.player.ammo > 0) {
        this.player.ammo--;
        this.fireCooldown = 0.07;
        this.shake = Math.max(this.shake, 0.16);
        this.combat.fireBullet(this.player.mesh.position, this.player.mesh.quaternion, 'player', this.player.team, 720, this.lockedTarget);
      }
      if (this.keys['KeyF'] && this.missileCooldown === 0 && this.player.missiles > 0) {
        if (!this.lockedTarget) {
          this.onKillFeed?.('No lock — keep target inside box within 1400m');
          this.missileCooldown = 0.5;
        } else {
          this.player.missiles--;
          this.missileCooldown = 1.6;
          this.combat.fireMissile(this.player.mesh.position, this.player.mesh.quaternion, 'player', this.player.team, this.lockedTarget);
        }
      }
    }

    // AI updates (including smooth runway takeoff when respawning)
    const allTargets = [this.player, ...this.entities];
    this.smokeTimer += dt;
    for (const e of allTargets) {
      this.updateHealthBar(e);
      if (this.smokeTimer > 0.12 && e.alive && e.hp < (e.maxHp || 100) * 0.5) {
        this.combat.spawnSmoke(e.mesh.position, 1.3, 0x334155);
      }
      if (e.isAI && e.alive) {
        if (e.autoTakeoff) {
          e.takeoffTimer += dt;
          const spd = 30 + e.takeoffTimer * 44;
          const dir = e.takeoffDir || 1;
          e.mesh.position.z += dir * spd * dt;
          if (e.takeoffTimer > 1.5) {
            e.mesh.position.y += (e.takeoffTimer - 1.5) * 34 * dt;
            const pitch = Math.min(0.18, (e.takeoffTimer - 1.5) * 0.14);
            e.mesh.rotation.set(pitch, dir === 1 ? Math.PI : 0, 0, 'YXZ');
          }
          if (e.mesh.position.y >= 115) e.autoTakeoff = false;
        } else {
          updateAIJet(e, allTargets, dt, this.difficulty, this.combat, (x, z) => this.getGroundHeight(x, z));
        }
      }
    }
    if (this.smokeTimer > 0.12) this.smokeTimer = 0;

    // Combat updates (authoritative remote damage relay in multiplayer)
    this.combat.update(dt, allTargets, (victim, dmg, ownerId) => {
      if (this.waitingForOpponent) return;

      if (victim.isRemote && ownerId === 'player') {
        if (this.isMultiplayer && this.network?.connected && !victim.shield) {
          this.network.sendEvent({
            type: 'damage',
            targetId: victim.id,
            dmg,
            weapon: dmg >= 35 ? 'missile' : 'cannon'
          });
        }
        return;
      }

      if (victim.id === 'player') {
        if (this.player.invincibleTimer > 0) return;
        this.player.hp -= dmg;
        this.shake = Math.max(this.shake, dmg >= 35 ? 1.0 : 0.25);
        if (this.player.hp <= 0) this.handlePlayerDeath(ownerId, 'combat');
        return;
      }

      if (victim.invincibleTimer > 0) return;
      victim.hp -= dmg;
      if (victim.hp <= 0 && victim.alive) {
        victim.alive = false;
        victim.deaths = (victim.deaths || 0) + 1;
        victim.mesh.visible = false;
        this.combat.spawnExplosion(victim.mesh.position, victim.isVIP ? 3.5 : 2.6);

        if (victim.isVIP) {
          this.scores.red += 5;
          if (!this.isMultiplayer) {
            this.finishSingleplayer(false, 'VIP-1 DESTROYED');
          } else {
            this.onKillFeed?.('VIP-1 was destroyed');
          }
          return;
        }

        if (ownerId === 'player') {
          this.kills++;
          this.player.kills++;
          this.scores[this.player.team]++;
          this.onKillFeed?.(`Eliminated ${victim.name}`);
          if (this.isPartyMatch) this.network?.sendEvent({ type: 'ai_kill', victim: victim.name });
        } else {
          const attacker = this.entities.find(e => e.id === ownerId);
          if (attacker) {
            attacker.kills = (attacker.kills || 0) + 1;
            this.scores[attacker.team]++;
          }
        }

        // Singleplayer win thresholds
        if (!this.isMultiplayer) {
          if (this.spMode === 'dogfight' && this.scores.blue >= this.targetKills) {
            this.finishSingleplayer(true, 'YOU WON THE 1v1 DUEL');
            return;
          }
          if (this.spMode === 'air_superiority') {
            if (this.scores.blue >= this.targetKills) {
              this.finishSingleplayer(true, 'AIR SUPERIORITY SECURED');
              return;
            }
            if (this.scores.red >= this.targetKills) {
              this.finishSingleplayer(false, 'ENEMY GAINED AIR SUPERIORITY');
              return;
            }
          }
        }

        // Respawn AI smoothly from the runway
        if (victim.isAI && this.spMode !== 'survival') {
          setTimeout(() => {
            if (this.mode === 'playing' && !this.frozenEnded) {
              this.respawnOnRunway(victim, Math.floor(Math.random() * 2), victim.team === 'red');
            }
          }, 2600);
        }
      }
    });

    // Survival wave progression
    if (this.spMode === 'survival' && !this.isMultiplayer) {
      const aliveEnemies = this.entities.filter(e => e.team === 'red' && e.alive).length;
      if (aliveEnemies === 0) {
        this.wave++;
        const nextCount = Math.min(8, 1 + this.wave);
        for (let i = 0; i < nextCount; i++) this.spawnAI('red', i + this.wave * 10, true);
        this.onKillFeed?.(`Wave ${this.wave} launched from enemy runway`);
      }
    }

    // Incoming missile warning
    const incoming = this.getIncomingMissile();
    if (incoming && this.player.alive) {
      const beepInterval = Math.max(140, Math.min(520, incoming.dist * 0.45));
      if (performance.now() - this.lastWarningBeep > beepInterval) {
        this.lastWarningBeep = performance.now();
        this.audio.playTone(1350, 920, 0.11, 'sawtooth', 0.13);
      }
    }

    // Camera follow
    const shakeVec = new THREE.Vector3(
      (Math.random() - 0.5) * this.shake * 2,
      (Math.random() - 0.5) * this.shake * 2,
      0
    );
    if (this.cameraMode === 0) {
      const offset = new THREE.Vector3(0, 5.5, 19).applyQuaternion(this.player.mesh.quaternion);
      this.camera.position.lerp(this.player.mesh.position.clone().add(offset).add(shakeVec), Math.min(1, dt * 8));
      this.camera.lookAt(this.player.mesh.position);
    } else {
      const offset = new THREE.Vector3(0, 1.35, -2.2).applyQuaternion(this.player.mesh.quaternion);
      this.camera.position.copy(this.player.mesh.position).add(offset).add(shakeVec);
      this.camera.quaternion.copy(this.player.mesh.quaternion);
    }

    // Send state to server
    if (this.isMultiplayer && this.network?.connected) {
      this.netSendTimer += dt;
      if (this.netSendTimer >= 0.05) {
        this.netSendTimer = 0;
        this.network.sendState(
          this.player.mesh.position,
          this.player.mesh.quaternion,
          this.player.hp,
          this.player.alive,
          this.player.invincibleTimer > 0
        );
      }
    }

    // Heading calculation from forward vector (0 = North/-Z, 90 = East/+X)
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.player.mesh.quaternion);
    const hdg = Math.round((Math.atan2(fwd.x, -fwd.z) * 180 / Math.PI + 360) % 360);

    const leaderboard = [this.player, ...this.entities.filter(e => !e.isVIP)]
      .sort((a, b) => ((b.kills || 0) - (a.kills || 0)) || ((a.deaths || 0) - (b.deaths || 0)))
      .slice(0, 6)
      .map(p => ({ name: p.name || 'Pilot', kills: p.kills || 0, team: p.team }));

    let extra = '';
    if (this.spMode === 'survival' && !this.isMultiplayer) extra = `WAVE ${this.wave} · LIVES ${this.lives}`;
    else if (this.spMode === 'escort' && this.vip) extra = `VIP ${Math.max(0, Math.round((this.vip.hp / this.vip.maxHp) * 100))}%`;
    else if (this.spMode === 'patrol') extra = `WP ${Math.min(this.patrolIndex + 1, this.patrolWaypoints.length)}/${this.patrolWaypoints.length}`;
    else if (this.targetKills > 0) extra = `FIRST TO ${this.targetKills}`;

    const status = this.waitingForOpponent
      ? 'WAITING FOR OPPONENT (1/2)'
      : !this.player.alive
        ? 'AIRCRAFT LOST — RESPAWNING'
        : this.player.autoTakeoff
          ? 'AUTO TAKEOFF'
          : this.player.invincibleTimer > 0
            ? `SHIELD ${Math.ceil(this.player.invincibleTimer)}s`
            : '';

    this.drawRadar(fwd);
    this.onHudUpdate?.({
      speed: Math.round(this.physics.speed * 1.94),
      alt: Math.round(this.player.mesh.position.y),
      hdg,
      thr: Math.round(this.physics.throttle * 100),
      hp: Math.max(0, Math.round(this.player.hp)),
      ammo: this.player.ammo,
      missiles: this.player.missiles,
      flares: this.player.flares,
      incomingMissile: Boolean(incoming),
      incomingDist: incoming ? incoming.dist : null,
      canFlare: Boolean(incoming && this.player.flares > 0 && this.flareCooldown <= 0),
      time: this.unlimitedTime ? -1 : this.matchTime,
      scores: this.scores,
      extra,
      status,
      leaderboard
    });
  }

  // Heading-up tactical radar: UP is always where your jet nose points
  drawRadar(fwdVec) {
    const ctx = this.radarCtx;
    const size = 148;
    const c = size / 2;
    const maxR = 62;
    const metersPerPx = 25; // ~1550m radar radius (shows all 4 green rings clearly!)

    ctx.clearRect(0, 0, size, size);

    // Subtle dark disc background
    ctx.fillStyle = 'rgba(11, 15, 20, 0.84)';
    ctx.beginPath();
    ctx.arc(c, c, maxR + 8, 0, Math.PI * 2);
    ctx.fill();

    // Normalized XZ forward & right basis
    const hdgLen = Math.hypot(fwdVec.x, fwdVec.z) || 1;
    const fx = fwdVec.x / hdgLen;
    const fz = fwdVec.z / hdgLen;
    const rx = -fz;
    const rz = fx;

    const toRadar = (wx, wz) => {
      const dx = wx - this.player.mesh.position.x;
      const dz = wz - this.player.mesh.position.z;
      const ahead = dx * fx + dz * fz;
      const side = dx * rx + dz * rz;
      return {
        x: c + side / metersPerPx,
        y: c - ahead / metersPerPx,
        distPx: Math.hypot(side, ahead) / metersPerPx
      };
    };

    // Range rings & crosshairs
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    [22, 42, maxR].forEach(r => {
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(c - maxR, c); ctx.lineTo(c + maxR, c);
    ctx.moveTo(c, c - maxR); ctx.lineTo(c, c + maxR);
    ctx.stroke();

    // Forward sightline cone (shows exactly where YOU are going)
    const grad = ctx.createRadialGradient(c, c, 2, c, c, maxR);
    grad.addColorStop(0, 'rgba(232, 168, 56, 0.28)');
    grad.addColorStop(1, 'rgba(232, 168, 56, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, maxR, -Math.PI / 2 - 0.38, -Math.PI / 2 + 0.38);
    ctx.closePath();
    ctx.fill();

    // Rotating compass labels (N, E, S, W)
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cardinals = [
      ['N', 0, -1, '#e8a838'],
      ['E', 1, 0, '#9aa6b5'],
      ['S', 0, 1, '#9aa6b5'],
      ['W', -1, 0, '#9aa6b5']
    ];
    cardinals.forEach(([label, wx, wz, color]) => {
      const ahead = wx * fx + wz * fz;
      const side = wx * rx + wz * rz;
      ctx.fillStyle = color;
      ctx.fillText(label, c + side * (maxR + 3), c - ahead * (maxR + 3));
    });

    // Runway line (base reference)
    const rStart = toRadar(0, -340);
    const rEnd = toRadar(0, 340);
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, maxR, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rStart.x, rStart.y);
    ctx.lineTo(rEnd.x, rEnd.y);
    ctx.stroke();
    ctx.restore();

    // Green resupply rings (hollow green circles, clamped to rim if outside)
    for (const r of this.resupplyRings) {
      const p = toRadar(r.mesh.position.x, r.mesh.position.z);
      let x = p.x, y = p.y;
      if (p.distPx > maxR - 4) {
        const s = (maxR - 4) / p.distPx;
        x = c + (x - c) * s;
        y = c + (y - c) * s;
      }
      ctx.strokeStyle = r.cooldown > 0 ? '#64748b' : '#34d399';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active Patrol waypoint
    if (this.spMode === 'patrol' && this.patrolWaypoints[this.patrolIndex]) {
      const wp = this.patrolWaypoints[this.patrolIndex];
      const p = toRadar(wp.mesh.position.x, wp.mesh.position.z);
      let x = p.x, y = p.y;
      if (p.distPx > maxR - 4) {
        const s = (maxR - 4) / p.distPx;
        x = c + (x - c) * s;
        y = c + (y - c) * s;
      }
      ctx.fillStyle = '#e8a838';
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Other aircraft contacts
    for (const e of this.entities) {
      if (!e.alive) continue;
      const p = toRadar(e.mesh.position.x, e.mesh.position.z);
      let x = p.x, y = p.y;
      if (p.distPx > maxR - 3) {
        const s = (maxR - 3) / p.distPx;
        x = c + (x - c) * s;
        y = c + (y - c) * s;
      }
      if (e.isVIP) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x - 3.5, y - 3.5, 7, 7);
      } else {
        ctx.fillStyle = e.team === this.player.team ? '#5c9ce6' : '#e05252';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Incoming missiles (blinking dots)
    for (const m of this.combat.missiles) {
      if (m.target !== this.player) continue;
      const p = toRadar(m.mesh.position.x, m.mesh.position.z);
      let x = p.x, y = p.y;
      if (p.distPx > maxR - 3) {
        const s = (maxR - 3) / p.distPx;
        x = c + (x - c) * s;
        y = c + (y - c) * s;
      }
      ctx.fillStyle = Math.floor(performance.now() / 110) % 2 === 0 ? '#facc15' : '#ef4444';
      ctx.beginPath();
      ctx.arc(x, y, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center marker: crisp directional aircraft chevron pointing straight UP (YOU)
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0c1015';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(c, c - 7.5);
    ctx.lineTo(c + 5.5, c + 5.5);
    ctx.lineTo(c, c + 2.5);
    ctx.lineTo(c - 5.5, c + 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}
