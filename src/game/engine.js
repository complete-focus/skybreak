import * as THREE from 'three';
import { MAPS } from '../config/maps.js';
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
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.5, 9000);
    this.combat = new CombatSystem(this.scene, audio);

    this.mode = 'menu'; // menu | hangar | playing
    this.cameraMode = 0; // 0 chase, 1 cockpit
    this.arcade = true;
    this.keys = {};
    this.entities = []; // AI + remote players
    this.player = null;
    this.physics = null;
    this.mapKey = 'ocean';
    this.matchTime = 300;
    this.scores = { blue: 0, red: 0 };
    this.kills = 0;
    this.deaths = 0;
    this.fireCooldown = 0;
    this.missileCooldown = 0;
    this.netSendTimer = 0;
    this.lastTime = performance.now();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyC') this.cameraMode = (this.cameraMode + 1) % 2;
      if (e.code === 'KeyG' && this.physics) {
        this.physics.gearDown = !this.physics.gearDown;
        const g = this.player.mesh.getObjectByName('gear');
        if (g) g.visible = this.physics.gearDown;
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    this.setupEnvironment('ocean', 'clear');
    this.showShowcaseJet(AIRCRAFT[0], 'steel');
    requestAnimationFrame((t) => this.loop(t));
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
    this.combat.bullets = [];
    this.combat.missiles = [];
    this.combat.explosions = [];
  }

  setupEnvironment(mapKey, weather = 'clear') {
    this.clearScene();
    this.mapKey = mapKey;
    const m = MAPS[mapKey] || MAPS.ocean;
    this.scene.background = new THREE.Color(m.skyTop);
    const fogDensity = weather === 'fog' ? 0.00055 : weather === 'storm' ? 0.00042 : 0.00018;
    this.scene.fog = new THREE.FogExp2(m.fogColor, fogDensity);

    const sun = new THREE.DirectionalLight(0xffffff, weather === 'storm' ? 0.7 : 1.6);
    sun.position.set(600, 1200, 400);
    this.scene.add(sun);
    this.scene.add(new THREE.HemisphereLight(0xbbe0ff, 0x334155, 0.9));

    // Ground / Ocean plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(12000, 12000),
      new THREE.MeshStandardMaterial({ color: m.groundColor, roughness: 0.7, metalness: 0.1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = m.waterLevel;
    this.scene.add(ground);

    // Islands / Mountains
    const hillMat = new THREE.MeshStandardMaterial({ color: m.islandColor, roughness: 0.9 });
    for (let i = 0; i < 28; i++) {
      const h = (0.35 + Math.random() * 0.85) * m.terrainHeight;
      const r = 140 + Math.random() * 260;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
      hill.position.set((Math.random() - 0.5) * 6000, m.waterLevel + h / 2, (Math.random() - 0.5) * 6000);
      this.scene.add(hill);
    }

    // Clouds
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
    for (let i = 0; i < 36; i++) {
      const cloud = new THREE.Mesh(new THREE.BoxGeometry(180 + Math.random() * 220, 24, 120 + Math.random() * 140), cloudMat);
      cloud.position.set((Math.random() - 0.5) * 6500, 620 + Math.random() * 480, (Math.random() - 0.5) * 6500);
      this.scene.add(cloud);
    }
  }

  showShowcaseJet(spec, livery) {
    this.mode = 'hangar';
    this.setupEnvironment(this.mapKey, 'clear');
    const mesh = buildFighterJet(spec, livery);
    mesh.position.set(0, 120, 0);
    this.scene.add(mesh);
    this.showcase = mesh;
  }

  startMatch({ aircraftSpec, livery, mapKey, weather, spMode, difficulty, isMultiplayer, network, team = 'blue' }) {
    this.mode = 'playing';
    this.isMultiplayer = isMultiplayer;
    this.network = network;
    this.spMode = spMode;
    this.difficulty = difficulty;
    this.matchTime = 300;
    this.scores = { blue: 0, red: 0 };
    this.kills = 0;
    this.deaths = 0;

    this.setupEnvironment(mapKey, weather);
    const mesh = buildFighterJet(aircraftSpec, livery);
    mesh.position.set(team === 'blue' ? -450 : 450, 260, 0);
    mesh.lookAt(0, 260, 0);
    this.scene.add(mesh);

    this.player = {
      id: 'player', mesh, team, alive: true,
      hp: aircraftSpec.hp, maxHp: aircraftSpec.hp,
      ammo: aircraftSpec.ammo, missiles: aircraftSpec.missiles,
      spec: aircraftSpec
    };
    this.physics = new FlightPhysics(aircraftSpec);

    // Spawn AI opponents in Singleplayer
    if (!isMultiplayer && spMode !== 'free_flight') {
      const count = spMode === 'survival' ? 6 : 4;
      for (let i = 0; i < count; i++) {
        this.spawnAI('red', i);
      }
      if (spMode === 'escort' || spMode === 'air_superiority') {
        this.spawnAI('blue', 100);
      }
    }
  }

  spawnAI(team, idx) {
    const spec = AIRCRAFT[Math.min(idx % AIRCRAFT.length, 5)];
    const mesh = buildFighterJet(spec, team === 'red' ? 'crimson' : 'steel');
    mesh.position.set((Math.random() - 0.5) * 1400, 220 + Math.random() * 240, (Math.random() - 0.5) * 1400);
    this.scene.add(mesh);
    this.entities.push({ id: `ai_${team}_${idx}`, isAI: true, team, mesh, hp: spec.hp, alive: true, spec });
  }

  syncRemotePlayer(p) {
    let existing = this.entities.find(e => e.id === p.id);
    if (!existing) {
      const spec = AIRCRAFT.find(a => a.id === p.aircraft) || AIRCRAFT[0];
      const mesh = buildFighterJet(spec, p.team === 'red' ? 'crimson' : 'steel');
      this.scene.add(mesh);
      existing = { id: p.id, name: p.name, team: p.team, mesh, hp: p.hp, alive: true, isRemote: true };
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
      this.camera.position.set(0, 125, 19);
      this.camera.lookAt(0, 120, 0);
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

    const input = {
      pitch: (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) - (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0),
      roll: (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) - (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0),
      yaw: (this.keys['KeyQ'] ? 1 : 0) - (this.keys['KeyE'] ? 1 : 0),
      thrust: this.keys['ShiftLeft'] || this.keys['ShiftRight'],
      brake: this.keys['ControlLeft'] || this.keys['ControlRight']
    };

    this.physics.update(this.player.mesh, input, dt, this.arcade);
    this.audio.updateEngine(this.physics.throttle, true);

    // Keep above ground
    if (this.player.mesh.position.y < 12) {
      this.player.mesh.position.y = 12;
      this.player.hp -= 20 * dt;
    }

    // Weapons
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    if (this.keys['Space'] && this.fireCooldown === 0 && this.player.ammo > 0) {
      this.player.ammo--;
      this.fireCooldown = 0.08;
      this.combat.fireBullet(this.player.mesh.position, this.player.mesh.quaternion, 'player', this.player.team);
    }
    if (this.keys['KeyF'] && this.missileCooldown === 0 && this.player.missiles > 0) {
      this.player.missiles--;
      this.missileCooldown = 2.2;
      const target = this.entities.find(e => e.alive && e.team !== this.player.team) || null;
      this.combat.fireMissile(this.player.mesh.position, this.player.mesh.quaternion, 'player', this.player.team, target);
    }

    // AI & Combat
    const allTargets = [this.player, ...this.entities];
    for (const e of this.entities) {
      if (e.isAI) updateAIJet(e, allTargets, dt, this.difficulty);
    }

    this.combat.update(dt, allTargets, (victim, dmg, ownerId) => {
      victim.hp -= dmg;
      if (victim.hp <= 0 && victim.alive) {
        victim.alive = false;
        this.combat.spawnExplosion(victim.mesh.position, 2.0);
        if (ownerId === 'player') {
          this.kills++;
          this.scores[this.player.team]++;
          this.onKillFeed?.(`You shot down ${victim.name || victim.id}!`);
          if (this.isMultiplayer) this.network?.sendEvent({ type: 'kill', victim: victim.name || victim.id });
        }
        // Respawn AI in Survival/Dogfight
        if (victim.isAI) {
          setTimeout(() => {
            victim.hp = victim.spec.hp;
            victim.alive = true;
            victim.mesh.position.set((Math.random() - 0.5) * 1800, 280, (Math.random() - 0.5) * 1800);
          }, 3000);
        }
      }
    });

    // Camera follow
    if (this.cameraMode === 0) {
      const offset = new THREE.Vector3(0, 5.5, 19).applyQuaternion(this.player.mesh.quaternion);
      this.camera.position.lerp(this.player.mesh.position.clone().add(offset), Math.min(1, dt * 8));
      this.camera.lookAt(this.player.mesh.position);
    } else {
      const offset = new THREE.Vector3(0, 1.4, -2.2).applyQuaternion(this.player.mesh.quaternion);
      this.camera.position.copy(this.player.mesh.position).add(offset);
      this.camera.quaternion.copy(this.player.mesh.quaternion);
    }

    // Multiplayer sync (20 Hz)
    if (this.isMultiplayer && this.network?.connected) {
      this.netSendTimer += dt;
      if (this.netSendTimer >= 0.05) {
        this.netSendTimer = 0;
        this.network.sendState(this.player.mesh.position, this.player.mesh.quaternion, this.player.hp);
      }
    }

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
      scores: this.scores
    });
  }

  drawRadar() {
    const ctx = this.radarCtx;
    ctx.clearRect(0, 0, 140, 140);
    ctx.strokeStyle = 'rgba(56,189,248,0.35)';
    ctx.beginPath(); ctx.arc(70, 70, 45, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(68, 68, 4, 4);

    for (const e of this.entities) {
      if (!e.alive) continue;
      const dx = (e.mesh.position.x - this.player.mesh.position.x) / 35;
      const dz = (e.mesh.position.z - this.player.mesh.position.z) / 35;
      if (Math.hypot(dx, dz) > 62) continue;
      ctx.fillStyle = e.team === this.player.team ? '#60a5fa' : '#f87171';
      ctx.fillRect(70 + dx - 2, 70 + dz - 2, 4, 4);
    }
  }
}
