import * as THREE from 'three';

export class CombatSystem {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.bullets = [];
    this.missiles = [];
    this.explosions = [];
    this.smokePuffs = [];

    this.bulletGeo = new THREE.BoxGeometry(0.45, 0.45, 6.5);
    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.missileGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.2, 6);
    this.missileGeo.rotateX(Math.PI / 2);
    this.missileMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xef4444, emissiveIntensity: 0.7 });
    this.smokeGeo = new THREE.SphereGeometry(1.1, 6, 6);
    this.smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55 });
  }

  fireBullet(origin, quaternion, ownerId, team, speed = 720, aimTarget = null) {
    const mesh = new THREE.Mesh(this.bulletGeo, this.bulletMat);
    mesh.position.copy(origin);
    mesh.quaternion.copy(quaternion);
    let dir = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion).normalize();

    // Gentle arcade aim-assist toward enemy in front of nose
    if (aimTarget && aimTarget.alive) {
      const toT = new THREE.Vector3().subVectors(aimTarget.mesh.position, origin).normalize();
      if (dir.angleTo(toT) < 0.22) dir.lerp(toT, 0.65).normalize();
    }

    this.scene.add(mesh);
    this.bullets.push({ mesh, dir, speed, life: 2.2, ownerId, team });
    if (ownerId === 'player') this.audio.playCannon();
  }

  fireMissile(origin, quaternion, ownerId, team, target = null) {
    const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
    mesh.position.copy(origin);
    mesh.quaternion.copy(quaternion);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion).normalize();
    this.scene.add(mesh);
    // Slightly reduced speed/fuel so evasive turns can beat the missile without letting players just fly straight away
    this.missiles.push({ mesh, dir, speed: 430, life: 5.4, age: 0, ownerId, team, target, smokeTimer: 0 });
    if (ownerId === 'player') this.audio.playMissile();
  }

  spawnSmoke(position, scale = 1, color = 0xe2e8f0) {
    const mat = this.smokeMat.clone();
    mat.color.setHex(color);
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.copy(position);
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);
    this.smokePuffs.push({ mesh, age: 0, maxAge: 0.75 });
  }

  spawnExplosion(position, scale = 1) {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(3.2 * scale, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.95 })
    );
    core.position.copy(position);
    this.scene.add(core);
    this.explosions.push({ mesh: core, age: 0, maxAge: 0.75, scale });

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.5 * scale, 0.7 * scale, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 })
    );
    ring.position.copy(position);
    ring.rotation.x = Math.PI / 2;
    this.scene.add(ring);
    this.explosions.push({ mesh: ring, age: 0, maxAge: 0.65, scale: scale * 1.4 });

    this.audio.playExplosion();
  }

  update(dt, targets, onHit) {
    // Bullets (generous hitbox & higher damage for fun arcade kills)
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.mesh.position.addScaledVector(b.dir, b.speed * dt);
      b.life -= dt;
      let hit = false;
      for (const t of targets) {
        if (t.alive && t.team !== b.team && b.mesh.position.distanceTo(t.mesh.position) < 16) {
          this.spawnSmoke(b.mesh.position, 0.9, 0xfbbf24);
          onHit(t, 24, b.ownerId);
          hit = true;
          break;
        }
      }
      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }

    // Homing missiles with balanced seeker cone & smoke trails
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age = (m.age || 0) + dt;
      if (m.target && m.target.alive) {
        const toTarget = new THREE.Vector3().subVectors(m.target.mesh.position, m.mesh.position);
        const dist = toTarget.length();
        if (dist > 0.001) {
          const desired = toTarget.divideScalar(dist);
          const alignment = m.dir.dot(desired);

          // After arming (0.4s), a sharp break turn beyond ~71 deg off-nose shakes the seeker off
          if (m.age > 0.4 && alignment < 0.32) {
            m.target = null;
          } else {
            const turnRate = m.age < 0.4 ? 1.8 : 2.95;
            m.dir.lerp(desired, Math.min(1, dt * turnRate)).normalize();
            m.mesh.lookAt(m.mesh.position.clone().add(m.dir));
          }
        }
      }
      m.mesh.position.addScaledVector(m.dir, m.speed * dt);
      m.life -= dt;
      m.smokeTimer += dt;
      if (m.smokeTimer > 0.03) {
        m.smokeTimer = 0;
        this.spawnSmoke(m.mesh.position, 0.85, 0xf1f5f9);
      }
      let hit = false;
      for (const t of targets) {
        if (t.alive && t.team !== m.team && m.mesh.position.distanceTo(t.mesh.position) < 20) {
          this.spawnExplosion(m.mesh.position, 1.8);
          onHit(t, 95, m.ownerId);
          hit = true;
          break;
        }
      }
      if (hit || m.life <= 0) {
        this.scene.remove(m.mesh);
        this.missiles.splice(i, 1);
      }
    }

    // Explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.age += dt;
      const p = e.age / e.maxAge;
      e.mesh.scale.setScalar(1 + p * 4.8 * e.scale);
      e.mesh.material.opacity = Math.max(0, 1 - p);
      if (e.age >= e.maxAge) {
        this.scene.remove(e.mesh);
        this.explosions.splice(i, 1);
      }
    }

    // Smoke puffs
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.age += dt;
      const p = s.age / s.maxAge;
      s.mesh.scale.addScalar(dt * 3.5);
      s.mesh.material.opacity = Math.max(0, 0.55 * (1 - p));
      if (s.age >= s.maxAge) {
        this.scene.remove(s.mesh);
        this.smokePuffs.splice(i, 1);
      }
    }
  }
}
