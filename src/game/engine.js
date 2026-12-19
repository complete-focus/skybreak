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
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.5, 14000);
    this.combat = new CombatSystem(this.scene, audio);

    this.mode = 'menu';
    this.cameraMode = 0;
    this.arcade = true;
    this.keys = {};
    this.entities = [];
    this.resupplyRings = [];
    this.player = null;
    this.physics = null;
    this.mapKey = 'mountain';
    this.matchTime = 300;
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
    this.lastTime = performance.now();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyC') this.cameraMode = (this.cameraMode + 1) % 2;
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

  // Returns the closest active missile targeting the player, or null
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
    if (!this.player || !this.player.alive || this.player.autoTakeoff) return;
    if (this.player.flares <= 0 || this.flareCooldown > 0) return;

    const incoming = this.getIncomingMissile();
    if (!incoming) {
      this.onKillFeed?.('NO INCOMING MISSILE — Flares stay ready');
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
    this.onKillFeed?.('FLARES DEPLOYED — Incoming missile defeated!');
  }

  stopGame() {
    this.mode = 'menu';
    this.audio.stopAll();
    this.clearScene();
    this.player = null;
    this.lockedTarget = null;
    const markers = document.getElementById('plane-markers');
    if (markers) markers.innerHTML = '';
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

    // Buildings & Tower
    const bMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 });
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

    // Harder, smaller & far-spread Green Resupply Rings positioned safely above terrain
    const ringGeo = new THREE.TorusGeometry(24, 2.2, 10, 28);
    const ringSpots = [
      [-2200, -2400, 260, 0.25],
      [2450, -1950, 380, -0.35],
      [-2350, 2250, 200, 0.45],
      [2150, 2550, 340, -0.25]
    ];
    ringSpots.forEach(([x, z, clearance, tilt]) => {
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.95 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(x, this.getGroundHeight(x, z) + clearance, z);
      ring.rotation.z = tilt;
      this.scene.add(ring);
      this.resupplyRings.push({ mesh: ring, cooldown: 0 });
    });
  }

  respawnOnRunway(entity, queueOffset = 0) {
    entity.hp = entity.maxHp;
    entity.alive = true;
    entity.mesh.visible = true;
    entity.ammo = entity.maxAmmo;
    entity.missiles = entity.maxMissiles;
    entity.flares = 4;
    entity.mesh.position.set(0, 25, 250 + queueOffset * 32);
    entity.mesh.rotation.set(0, 0, 0);
    entity.autoTakeoff = true;
    entity.takeoffTimer = 0;
    entity.invincibleTimer = 5.0;

    // Clear old missiles still trying to chase this entity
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

  showShowcaseJet(spec, livery) {
    this.mode = 'hangar';
    this.setupEnvironment(this.mapKey);
    const mesh = buildFighterJet(spec, livery);
    mesh.position.set(0, 220, 0);
    this.scene.add(mesh);
    this.showcase = mesh;
  }

  startMatch({ aircraftSpec, livery, mapKey, spMode, difficulty, isMultiplayer, network, team = 'blue', callsign = 'You', queueIndex = 0 }) {
    this.mode = 'playing';
    this.isMultiplayer = isMultiplayer;
    this.network = network;
    this.spMode = spMode;
    this.difficulty = difficulty;
    this.matchTime = 300;
    this.wave = 1;
    this.scores = { blue: 0, red: 0 };
    this.kills = 0;
    this.deaths = 0;

    this.audio.init();
    this.setupEnvironment(mapKey);
    const mesh = buildFighterJet(aircraftSpec, livery);
    this.attachHealthBar(mesh);
    this.scene.add(mesh);

    this.player = {
      id: 'player', name: callsign, mesh, team, alive: true,
      hp: aircraftSpec.hp, maxHp: aircraftSpec.hp,
      ammo: aircraftSpec.ammo, maxAmmo: aircraftSpec.ammo,
      missiles: aircraftSpec.missiles, maxMissiles: aircraftSpec.missiles,
      flares: 4, spec: aircraftSpec, kills: 0
    };
    this.physics = new FlightPhysics(aircraftSpec);
    this.respawnOnRunway(this.player, queueIndex);

    if (spMode !== 'free_flight') {
      const enemyCount = spMode === 'survival' ? 3 : spMode === 'dogfight' ? 5 : 4;
      for (let i = 0; i < enemyCount; i++) this.spawnAI('red', i);
      if (spMode === 'air_superiority' || spMode === 'escort' || isMultiplayer) {
        this.spawnAI('blue', 100);
        this.spawnAI('blue', 101);
      }
    }
  }

  spawnAI(team, idx) {
    const spec = AIRCRAFT[idx % AIRCRAFT.length];
    const mesh = buildFighterJet(spec, team === 'red' ? 'crimson' : 'steel');
    this.attachHealthBar(mesh);
    mesh.position.set((Math.random() - 0.5) * 900, 240 + Math.random() * 140, -650 - Math.random() * 450);
    mesh.rotation.set(0, 0, 0);
    this.scene.add(mesh);
    this.entities.push({
      id: `ai_${team}_${Date.now()}_${idx}`,
      name: team === 'red' ? `ACE-${(idx % 9) + 1}` : `WING-${(idx % 9) + 1}`,
      isAI: true, team, mesh, hp: spec.hp, maxHp: spec.hp, alive: true, spec, kills: 0
    });
  }

  syncRemotePlayer(p) {
    let existing = this.entities.find(e => e.id === p.id);
    if (!existing) {
      const spec = AIRCRAFT.find(a => a.id === p.aircraft) || AIRCRAFT[0];
      const mesh = buildFighterJet(spec, p.team === 'red' ? 'crimson' : 'steel');
      this.attachHealthBar(mesh);
      this.scene.add(mesh);
      existing = { id: p.id, name: p.name, team: p.team, mesh, hp: p.hp || spec.hp, maxHp: spec.hp, alive: true, isRemote: true, kills: p.kills || 0 };
      this.entities.push(existing);
    }
    if (p.p) existing.mesh.position.set(p.p[0], p.p[1], p.p[2]);
    if (p.q) existing.mesh.quaternion.set(p.q[0], p.q[1], p.q[2], p.q[3]);
    if (typeof p.hp === 'number') existing.hp = p.hp;
    if (typeof p.kills === 'number') existing.kills = p.kills;
  }

  removeRemotePlayer(id) {
    const idx = this.entities.findIndex(e => e.id === id);
    if (idx !== -1) {
      this.scene.remove(this.entities[idx].mesh);
      this.entities.splice(idx, 1);
    }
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
        sy = h - 40;
      }
      sx = Math.max(26, Math.min(w - 26, sx));
      sy = Math.max(58, Math.min(h - 58, sy));

      const ally = e.team === this.player.team ? 'ally' : '';
      html += `<div class="plane-marker ${ally}" style="left:${sx}px;top:${sy}px"><div class="diamond"></div><span>${e.name} ${dist}m</span></div>`;
    }
    container.innerHTML = html;
  }

  updateLockOn() {
    this.lockedTarget = null;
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

    if (this.mode === 'hangar' && this.showcase) {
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
    this.matchTime = Math.max(0, this.matchTime - dt);
    if (this.matchTime === 0 && !this.isMultiplayer) {
      this.onMatchEnd?.();
      this.mode = 'menu';
      this.audio.stopAll();
      return;
    }

    this.flareCooldown = Math.max(0, this.flareCooldown - dt);
    this.shake = Math.max(0, this.shake - dt * 4);
    if (this.player.invincibleTimer > 0) this.player.invincibleTimer = Math.max(0, this.player.invincibleTimer - dt);

    // Resupply rings (tighter 29m pickup radius, 20s cooldown with dim indicator)
    for (const r of this.resupplyRings) {
      r.mesh.rotation.y += dt * 1.4;
      r.cooldown = Math.max(0, r.cooldown - dt);
      r.mesh.material.opacity = r.cooldown > 0 ? 0.2 : 0.95;
      r.mesh.material.color.setHex(r.cooldown > 0 ? 0x64748b : 0x22c55e);

      if (this.player.alive && r.cooldown === 0 && this.player.mesh.position.distanceTo(r.mesh.position) < 29) {
        this.player.hp = this.player.maxHp;
        this.player.ammo = this.player.maxAmmo;
        this.player.missiles = this.player.maxMissiles;
        this.player.flares = 4;
        r.cooldown = 20;
        this.onKillFeed?.('RESUPPLIED! Full HP, Ammo, Missiles & Flares');
      }
    }

    // Player movement / crash freeze / auto-takeoff
    if (!this.player.alive) {
      this.audio.updateEngine(0, false);
    } else if (this.player.autoTakeoff) {
      this.player.takeoffTimer += dt;
      const spd = 28 + this.player.takeoffTimer * 42;
      this.physics.speed = spd;
      this.player.mesh.position.z -= spd * dt;
      if (this.player.takeoffTimer > 1.8) {
        this.player.mesh.position.y += (this.player.takeoffTimer - 1.8) * 32 * dt;
        this.player.mesh.rotation.x = Math.min(0.18, (this.player.takeoffTimer - 1.8) * 0.14);
      }
      if (this.player.mesh.position.y >= 95) {
        this.player.autoTakeoff = false;
        this.physics.gearDown = false;
        const g = this.player.mesh.getObjectByName('gear');
        if (g) g.visible = false;
        this.onKillFeed?.('AIRBORNE! Controls active.');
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
        this.player.alive = false;
        this.player.mesh.visible = false;
        this.shake = 1.6;
        this.combat.spawnExplosion(this.player.mesh.position, 3.0);
        this.deaths++;
        this.scores.red++;
        this.onKillFeed?.('CRASHED! Returning to runway...');
        setTimeout(() => this.respawnOnRunway(this.player), 2200);
      }
    }

    // Dynamic FOV + afterburner
    const targetFov = 66 + Math.max(0, this.physics.throttle - 0.5) * 20;
    this.camera.fov += (targetFov - this.camera.fov) * dt * 4;
    this.camera.updateProjectionMatrix();
    const ab = this.player.mesh.getObjectByName('afterburner');
    if (ab) ab.scale.set(1, 1, 0.55 + this.physics.throttle * 1.4);

    this.updateLockOn();
    this.renderPlaneMarkers();

    // Weapons
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    if (this.player.alive && !this.player.autoTakeoff) {
      if (this.keys['Space'] && this.fireCooldown === 0 && this.player.ammo > 0) {
        this.player.ammo--;
        this.fireCooldown = 0.07;
        this.shake = Math.max(this.shake, 0.18);
        this.combat.fireBullet(this.player.mesh.position, this.player.mesh.quaternion, 'player', this.player.team, 720, this.lockedTarget);
      }
      if (this.keys['KeyF'] && this.missileCooldown === 0 && this.player.missiles > 0) {
        if (!this.lockedTarget) {
          this.onKillFeed?.('NO LOCK — Put enemy inside box & within 1400m!');
          this.missileCooldown = 0.5;
        } else {
          this.player.missiles--;
          this.missileCooldown = 1.6;
          this.combat.fireMissile(this.player.mesh.position, this.player.mesh.quaternion, 'player', this.player.team, this.lockedTarget);
        }
      }
    }

    const allTargets = [this.player, ...this.entities];
    this.smokeTimer += dt;
    for (const e of allTargets) {
      this.updateHealthBar(e);
      if (this.smokeTimer > 0.12 && e.alive && e.hp < (e.maxHp || 100) * 0.5) {
        this.combat.spawnSmoke(e.mesh.position, 1.3, 0x334155);
      }
      if (e.isAI) updateAIJet(e, allTargets, dt, this.difficulty, this.combat, (x, z) => this.getGroundHeight(x, z));
    }
    if (this.smokeTimer > 0.12) this.smokeTimer = 0;

    this.combat.update(dt, allTargets, (victim, dmg, ownerId) => {
      if (victim.invincibleTimer > 0) return;
      victim.hp -= dmg;
      if (victim.hp <= 0 && victim.alive) {
        victim.alive = false;
        victim.mesh.visible = false;
        this.combat.spawnExplosion(victim.mesh.position, 2.6);
        if (victim.id === 'player') {
          this.shake = 1.6;
          this.deaths++;
          this.scores.red++;
          this.onKillFeed?.('Shot down! Respawning on runway...');
          setTimeout(() => this.respawnOnRunway(this.player), 2200);
        } else {
          if (ownerId === 'player') {
            this.kills++;
            this.player.kills++;
            this.scores[this.player.team]++;
            this.onKillFeed?.(`Eliminated ${victim.name}!`);
            if (this.isMultiplayer) this.network?.sendEvent({ type: 'kill', victim: victim.name });
          } else {
            const attacker = this.entities.find(e => e.id === ownerId);
            if (attacker) { attacker.kills = (attacker.kills || 0) + 1; this.scores[attacker.team]++; }
          }
          if (victim.isAI && this.spMode !== 'survival') {
            setTimeout(() => {
              victim.hp = victim.maxHp;
              victim.alive = true;
              victim.mesh.visible = true;
              victim.mesh.position.set(0, 26, -240);
              victim.mesh.rotation.set(0, Math.PI, 0);
            }, 2800);
          }
        }
      }
    });

    // Check incoming missile AFTER combat updates so destroyed/evaded missiles stop warning instantly
    const incoming = this.getIncomingMissile();
    if (incoming && this.player.alive) {
      const beepInterval = Math.max(140, Math.min(520, incoming.dist * 0.45));
      if (performance.now() - this.lastWarningBeep > beepInterval) {
        this.lastWarningBeep = performance.now();
        this.audio.playTone(1350, 920, 0.11, 'sawtooth', 0.13);
      }
    }

    if (this.spMode === 'survival') {
      const aliveEnemies = this.entities.filter(e => e.team === 'red' && e.alive).length;
      if (aliveEnemies === 0) {
        this.wave++;
        for (let i = 0; i < 2 + this.wave; i++) this.spawnAI('red', i + this.wave * 10);
        this.onKillFeed?.(`WAVE ${this.wave} INCOMING!`);
      }
    }

    // Camera follow with explosion shake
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

    if (this.isMultiplayer && this.network?.connected) {
      this.netSendTimer += dt;
      if (this.netSendTimer >= 0.05) {
        this.netSendTimer = 0;
        this.network.sendState(this.player.mesh.position, this.player.mesh.quaternion, this.player.hp);
      }
    }

    const leaderboard = [this.player, ...this.entities]
      .sort((a, b) => (b.kills || 0) - (a.kills || 0))
      .slice(0, 6)
      .map(p => ({ name: p.name || 'Pilot', kills: p.kills || 0, team: p.team }));

    this.drawRadar();
    this.onHudUpdate?.({
      speed: Math.round(this.physics.speed * 1.94),
      alt: Math.round(this.player.mesh.position.y),
      hdg: Math.round(((new THREE.Euler().setFromQuaternion(this.player.mesh.quaternion, 'YXZ').y * 180 / Math.PI) + 360) % 360),
      thr: Math.round(this.physics.throttle * 100),
      hp: Math.max(0, Math.round(this.player.hp)),
      ammo: this.player.ammo,
      missiles: this.player.missiles,
      flares: this.player.flares,
      incomingMissile: Boolean(incoming),
      incomingDist: incoming ? incoming.dist : null,
      canFlare: Boolean(incoming && this.player.flares > 0 && this.flareCooldown <= 0),
      time: this.matchTime,
      scores: this.scores,
      wave: this.spMode === 'survival' ? `WAVE ${this.wave}` : '',
      status: !this.player.alive ? 'CRASHED — RESPAWNING...' : this.player.autoTakeoff ? 'AUTO TAKEOFF...' : this.player.invincibleTimer > 0 ? `SHIELD: ${Math.ceil(this.player.invincibleTimer)}s` : '',
      leaderboard
    });
  }

  drawRadar() {
    const ctx = this.radarCtx;
    ctx.clearRect(0, 0, 136, 136);
    ctx.strokeStyle = 'rgba(56,189,248,0.35)';
    ctx.beginPath(); ctx.arc(68, 68, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(66, 66, 4, 4);

    // Resupply rings (clamped to radar edge when far away so you can still track them)
    for (const r of this.resupplyRings) {
      let dx = (r.mesh.position.x - this.player.mesh.position.x) / 45;
      let dz = (r.mesh.position.z - this.player.mesh.position.z) / 45;
      const dist = Math.hypot(dx, dz);
      if (dist > 59) {
        dx = (dx / dist) * 59;
        dz = (dz / dist) * 59;
      }
      ctx.fillStyle = r.cooldown > 0 ? '#64748b' : '#22c55e';
      ctx.fillRect(68 + dx - 2.5, 68 + dz - 2.5, 5, 5);
    }

    // Other aircraft
    for (const e of this.entities) {
      if (!e.alive) continue;
      const dx = (e.mesh.position.x - this.player.mesh.position.x) / 45;
      const dz = (e.mesh.position.z - this.player.mesh.position.z) / 45;
      if (Math.hypot(dx, dz) > 60) continue;
      ctx.fillStyle = e.team === this.player.team ? '#60a5fa' : '#f87171';
      ctx.fillRect(68 + dx - 2, 68 + dz - 2, 4, 4);
    }

    // Incoming missiles chasing the player (flashing yellow dots)
    for (const m of this.combat.missiles) {
      if (m.target !== this.player) continue;
      let dx = (m.mesh.position.x - this.player.mesh.position.x) / 45;
      let dz = (m.mesh.position.z - this.player.mesh.position.z) / 45;
      const dist = Math.hypot(dx, dz);
      if (dist > 58) {
        dx = (dx / dist) * 58;
        dz = (dz / dist) * 58;
      }
      ctx.fillStyle = (Math.floor(performance.now() / 120) % 2 === 0) ? '#facc15' : '#ef4444';
      ctx.beginPath();
      ctx.arc(68 + dx, 68 + dz, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
