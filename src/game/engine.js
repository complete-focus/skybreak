import * as THREE from 'three';
import { AIRCRAFT } from '../config/aircraft.js';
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
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.5, 11000);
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
    this.netSendTimer = 0;
    this.smokeTimer = 0;
    this.lastTime = performance.now();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyC') this.cameraMode = (this.cameraMode + 1) % 2;
      if (e.code === 'KeyG' && this.physics && this.player) {
        this.physics.gearDown = !this.physics.gearDown;
        const g = this.player.mesh.getObjectByName('gear');
        if (g) g.visible = this.physics.gearDown;
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    requestAnimationFrame((t) => this.loop(t));
  }

  // Create a floating 3D health bar attached above a jet
  attachHealthBar(mesh) {
    const group = new THREE.Group();
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 1.3),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(9.4, 0.85),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    fill.position.z = 0.05;
    fill.name = 'hpFill';
    group.add(bg, fill);
    group.position.set(0, 6.2, 0);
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
    fill.position.x = -(1 - pct) * 4.7;
    fill.material.color.setHex(pct > 0.55 ? 0x22c55e : pct > 0.28 ? 0xfacc15 : 0xef4444);
  }

  getGroundHeight(x, z) {
    const h =
      Math.sin(x * 0.001) * Math.cos(z * 0.001) * 180 +
      Math.sin(x * 0.0025 + 1.1) * 65 +
      Math.cos(z * 0.0021 - 0.7) * 55 +
      Math.sin((x + z) * 0.0005) * 120;
    const dist = Math.hypot(x, z);
    const blend = Math.min(1, Math.max(0, (dist - 360) / 520));
    return Math.max(0, h * blend + 20);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  setQuality(level) {
    const ratio = level === 'low' ? 0.75 : level === 'high' ? Math.min(window.devicePixelRatio, 2) : 1.0;
    this.renderer.setPixelRatio(ratio);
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

    const skyColor = mapKey === 'desert' ? 0x60a5fa : 0x38bdf8;
    const fogColor = mapKey === 'desert' ? 0xfde68a : 0xbae6fd;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(fogColor, 0.00011);

    const sun = new THREE.DirectionalLight(0xfffbeb, 2.1);
    sun.position.set(1000, 1800, 700);
    this.scene.add(sun);
    this.scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x4d7c0f, 1.05));

    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(140, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    sunDisc.position.set(2200, 2600, -3200);
    this.scene.add(sunDisc);

    // Sunny mostly-land terrain
    const size = 9000;
    const segs = 100;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const cGrass = new THREE.Color(mapKey === 'desert' ? 0xd9a05b : mapKey === 'archipelago' ? 0x22c55e : 0x3f8f3f);
    const cRock = new THREE.Color(mapKey === 'desert' ? 0xa16207 : 0x64748b);
    const cSnow = new THREE.Color(0xf8fafc);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const y = this.getGroundHeight(x, z);
      pos.setY(i, y);
      let c = cGrass.clone();
      if (y > 240) c.lerp(cSnow, Math.min(1, (y - 240) / 130));
      else if (y > 110) c.lerp(cRock, (y - 110) / 130);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));

    // Central Runway
    const runway = new THREE.Mesh(
      new THREE.BoxGeometry(44, 2, 620),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
    );
    runway.position.set(0, 21, 0);
    this.scene.add(runway);

    // Hangars & Tower
    const bMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 });
    for (let i = 0; i < 6; i++) {
      const hangar = new THREE.Mesh(new THREE.BoxGeometry(48, 18, 36), bMat);
      hangar.position.set(70, 29, -200 + i * 75);
      this.scene.add(hangar);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(50, 4, 38), roofMat);
      roof.position.set(70, 40, -200 + i * 75);
      this.scene.add(roof);
    }
    const tower = new THREE.Mesh(new THREE.BoxGeometry(16, 64, 16), bMat);
    tower.position.set(-55, 52, -40);
    this.scene.add(tower);

    // Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x713f12 });
    const leafMat = new THREE.MeshStandardMaterial({ color: mapKey === 'desert' ? 0x84cc16 : 0x15803d });
    for (let i = 0; i < 120; i++) {
      const tx = (Math.random() - 0.5) * 4200;
      const tz = (Math.random() - 0.5) * 4200;
      if (Math.hypot(tx, tz) < 340) continue;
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

    // Green Resupply Rings
    const ringGeo = new THREE.TorusGeometry(44, 3.4, 10, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    [[0, 260, -650], [0, 260, 650], [850, 310, 0], [-850, 310, 0]].forEach(([x, y, z]) => {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(x, y, z);
      this.scene.add(ring);
      this.resupplyRings.push({ mesh: ring, cooldown: 0 });
    });
  }

  respawnOnRunway(entity) {
    entity.hp = entity.maxHp;
    entity.alive = true;
    entity.ammo = entity.maxAmmo;
    entity.missiles = entity.maxMissiles;
    entity.mesh.position.set(0, 26, 230);
    entity.mesh.rotation.set(0.06, 0, 0);
    if (this.physics) {
      this.physics.gearDown = true;
      this.physics.speed = entity.spec.maxSpeed * 0.4;
      this.physics.throttle = 0.75;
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

  startMatch({ aircraftSpec, livery, mapKey, spMode, difficulty, isMultiplayer, network, team = 'blue', callsign = 'You' }) {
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

    this.setupEnvironment(mapKey);
    const mesh = buildFighterJet(aircraftSpec, livery);
    this.attachHealthBar(mesh);
    this.scene.add(mesh);

    this.player = {
      id: 'player', name: callsign, mesh, team, alive: true,
      hp: aircraftSpec.hp, maxHp: aircraftSpec.hp,
      ammo: aircraftSpec.ammo, maxAmmo: aircraftSpec.ammo,
      missiles: aircraftSpec.missiles, maxMissiles: aircraftSpec.missiles,
      spec: aircraftSpec, kills: 0
    };
    this.physics = new FlightPhysics(aircraftSpec);
    this.respawnOnRunway(this.player);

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
    mesh.position.set((Math.random() - 0.5) * 1400, 300 + Math.random() * 180, (Math.random() - 0.5) * 1400);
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
      existing = { id: p.id, name: p.name, team: p.team, mesh, hp: p.hp || spec.hp, maxHp: spec.hp, alive: true, isRemote: true, kills: 0 };
      this.entities.push(existing);
    }
    if (p.p) existing.mesh.position.set(p.p[0], p.p[1], p.p[2]);
    if (p.q) existing.mesh.quaternion.set(p.q[0], p.q[1], p.q[2], p.q[3]);
    if (typeof p.hp === 'number') existing.hp = p.hp;
  }

  removeRemotePlayer(id) {
    const idx = this.entities.findIndex(e => e.id === id);
    if (idx !== -1) {
      this.scene.remove(this.entities[idx].mesh);
      this.entities.splice(idx, 1);
    }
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
    if (this.matchTime === 0) {
      this.onMatchEnd?.();
      this.mode = 'menu';
      return;
    }

    // Resupply rings
    for (const r of this.resupplyRings) {
      r.mesh.rotation.y += dt * 1.4;
      r.cooldown = Math.max(0, r.cooldown - dt);
      if (r.cooldown === 0 && this.player.mesh.position.distanceTo(r.mesh.position) < 55) {
        this.player.hp = this.player.maxHp;
        this.player.ammo = this.player.maxAmmo;
        this.player.missiles = this.player.maxMissiles;
        r.cooldown = 12;
        this.onKillFeed?.('RESUPPLIED! Full HP, Ammo & Missiles');
      }
    }

    // Controls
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

    // Auto-retract landing gear after takeoff
    if (this.physics.gearDown && this.player.mesh.position.y > 65) {
      this.physics.gearDown = false;
      const g = this.player.mesh.getObjectByName('gear');
      if (g) g.visible = false;
      this.onKillFeed?.('Gear retracted!');
    }

    const ab = this.player.mesh.getObjectByName('afterburner');
    if (ab) ab.scale.set(1, 1, 0.55 + this.physics.throttle * 1.35);

    const minGround = this.getGroundHeight(this.player.mesh.position.x, this.player.mesh.position.z) + 5;
    if (this.player.mesh.position.y < minGround) {
      this.player.mesh.position.y = minGround;
    }

    // Nearest enemy for aim-assist & missiles
    const enemyTarget = this.entities.find(e => e.alive && e.team !== this.player.team) || null;

    // Weapons
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    if (this.keys['Space'] && this.fireCooldown === 0 && this.player.ammo > 0) {
      this.player.ammo--;
      this.fireCooldown = 0.07;
      this.combat.fireBullet(this.player.mesh.position, this.player.mesh.quaternion, 'player', this.player.team, 720, enemyTarget);
    }
    if (this.keys['KeyF'] && this.missileCooldown === 0 && this.player.missiles > 0) {
      this.player.missiles--;
      this.missileCooldown = 1.6;
      this.combat.fireMissile(this.player.mesh.position, this.player.mesh.quaternion, 'player', this.player.team, enemyTarget);
    }

    const allTargets = [this.player, ...this.entities];
    this.smokeTimer += dt;

    for (const e of allTargets) {
      this.updateHealthBar(e);
      // Trailing damage smoke when under 50% HP
      if (this.smokeTimer > 0.12 && e.alive && e.hp < (e.maxHp || 100) * 0.5) {
        this.combat.spawnSmoke(e.mesh.position, 1.3, 0x334155);
      }
      if (e.isAI) updateAIJet(e, allTargets, dt, this.difficulty, this.combat, (x, z) => this.getGroundHeight(x, z));
    }
    if (this.smokeTimer > 0.12) this.smokeTimer = 0;

    this.combat.update(dt, allTargets, (victim, dmg, ownerId) => {
      victim.hp -= dmg;
      if (victim.hp <= 0 && victim.alive) {
        victim.alive = false;
        this.combat.spawnExplosion(victim.mesh.position, 2.5);
        if (victim.id === 'player') {
          this.deaths++;
          this.scores.red++;
          this.onKillFeed?.('Shot down! Respawning on runway...');
          setTimeout(() => this.respawnOnRunway(this.player), 1800);
        } else {
          if (ownerId === 'player') {
            this.kills++;
            this.player.kills++;
            this.scores[this.player.team]++;
            this.onKillFeed?.(`Eliminated ${victim.name}!`);
            if (this.isMultiplayer) this.network?.sendEvent({ type: 'kill', victim: victim.name });
          } else {
            const attacker = this.entities.find(e => e.id === ownerId);
            if (attacker) {
              attacker.kills = (attacker.kills || 0) + 1;
              this.scores[attacker.team]++;
            }
          }
          if (victim.isAI && this.spMode !== 'survival') {
            setTimeout(() => {
              victim.hp = victim.maxHp;
              victim.alive = true;
              victim.mesh.position.set(0, 26, -240);
            }, 3000);
          }
        }
      }
    });

    if (this.spMode === 'survival') {
      const aliveEnemies = this.entities.filter(e => e.team === 'red' && e.alive).length;
      if (aliveEnemies === 0) {
        this.wave++;
        for (let i = 0; i < 2 + this.wave; i++) this.spawnAI('red', i + this.wave * 10);
        this.onKillFeed?.(`WAVE ${this.wave} INCOMING!`);
      }
    }

    // Camera follow
    if (this.cameraMode === 0) {
      const offset = new THREE.Vector3(0, 5.5, 19).applyQuaternion(this.player.mesh.quaternion);
      this.camera.position.lerp(this.player.mesh.position.clone().add(offset), Math.min(1, dt * 8));
      this.camera.lookAt(this.player.mesh.position);
    } else {
      const offset = new THREE.Vector3(0, 1.35, -2.2).applyQuaternion(this.player.mesh.quaternion);
      this.camera.position.copy(this.player.mesh.position).add(offset);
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
      time: this.matchTime,
      scores: this.scores,
      wave: this.spMode === 'survival' ? `WAVE ${this.wave}` : '',
      leaderboard
    });
  }

  drawRadar() {
    const ctx = this.radarCtx;
    ctx.clearRect(0, 0, 140, 140);
    ctx.strokeStyle = 'rgba(56,189,248,0.35)';
    ctx.beginPath(); ctx.arc(70, 70, 45, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(68, 68, 4, 4);

    for (const r of this.resupplyRings) {
      const dx = (r.mesh.position.x - this.player.mesh.position.x) / 38;
      const dz = (r.mesh.position.z - this.player.mesh.position.z) / 38;
      if (Math.hypot(dx, dz) > 62) continue;
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(70 + dx - 2, 70 + dz - 2, 4, 4);
    }

    for (const e of this.entities) {
      if (!e.alive) continue;
      const dx = (e.mesh.position.x - this.player.mesh.position.x) / 38;
      const dz = (e.mesh.position.z - this.player.mesh.position.z) / 38;
      if (Math.hypot(dx, dz) > 62) continue;
      ctx.fillStyle = e.team === this.player.team ? '#60a5fa' : '#f87171';
      ctx.fillRect(70 + dx - 2, 70 + dz - 2, 4, 4);
    }
  }
}
