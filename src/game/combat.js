import * as THREE from 'three';

export class CombatSystem {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.bullets = [];
    this.missiles = [];
    this.explosions = [];
    this.bulletGeo = new THREE.BoxGeometry(0.25, 0.25, 4.5);
    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    this.missileGeo = new THREE.CylinderGeometry(0.18, 0.22, 2.4, 6);
    this.missileGeo.rotateX(Math.PI / 2);
    this.missileMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xef4444, emissiveIntensity: 0.4 });
  }

  fireBullet(origin, quaternion, ownerId, team, speed = 520) {
    const mesh = new THREE.Mesh(this.bulletGeo, this.bulletMat);
    mesh.position.copy(origin);
    mesh.quaternion.copy(quaternion);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion).normalize();
    this.scene.add(mesh);
    this.bullets.push({ mesh, dir, speed, life: 2.0, ownerId, team });
    if (ownerId === 'player') this.audio.playCannon();
  }

  fireMissile(origin, quaternion, ownerId, team, target = null) {
    const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
    mesh.position.copy(origin);
    mesh.quaternion.copy(quaternion);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion).normalize();
    this.scene.add(mesh);
    this.missiles.push({ mesh, dir, speed: 340, life: 5.5, ownerId, team, target });
    if (ownerId === 'player') this.audio.playMissile();
  }

  spawnExplosion(position, scale = 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.5 * scale, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 })
    );
    mesh.position.copy(position);
    this.scene.add(mesh);
    this.explosions.push({ mesh, age: 0, maxAge: 0.65, scale });
    this.audio.playExplosion();
  }

  update(dt, targets, onHit) {
    // Update bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.mesh.position.addScaledVector(b.dir, b.speed * dt);
      b.life -= dt;
      let hit = false;
      for (const t of targets) {
        if (t.alive && t.team !== b.team && b.mesh.position.distanceTo(t.mesh.position) < 9) {
          onHit(t, 12, b.ownerId);
          hit = true;
          break;
        }
      }
      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }

    // Update fictional arcade missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      if (m.target && m.target.alive) {
        const desired = new THREE.Vector3().subVectors(m.target.mesh.position, m.mesh.position).normalize();
        m.dir.lerp(desired, Math.min(1, dt * 2.8)).normalize();
        m.mesh.lookAt(m.mesh.position.clone().add(m.dir));
      }
      m.mesh.position.addScaledVector(m.dir, m.speed * dt);
      m.life -= dt;
      let hit = false;
      for (const t of targets) {
        if (t.alive && t.team !== m.team && m.mesh.position.distanceTo(t.mesh.position) < 16) {
          this.spawnExplosion(m.mesh.position, 1.4);
          onHit(t, 65, m.ownerId);
          hit = true;
          break;
        }
      }
      if (hit || m.life <= 0) {
        this.scene.remove(m.mesh);
        this.missiles.splice(i, 1);
      }
    }

    // Update explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.age += dt;
      const p = e.age / e.maxAge;
      e.mesh.scale.setScalar(1 + p * 4 * e.scale);
      e.mesh.material.opacity = Math.max(0, 1 - p);
      if (e.age >= e.maxAge) {
        this.scene.remove(e.mesh);
        this.explosions.splice(i, 1);
      }
    }
  }
}
