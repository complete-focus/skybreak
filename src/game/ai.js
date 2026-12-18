import * as THREE from 'three';

export function updateAIJet(ai, targets, dt, difficulty = 'medium', combat, getGroundHeight) {
  if (!ai.alive) return;

  const speed = difficulty === 'hard' ? 175 : difficulty === 'easy' ? 120 : 148;
  const turnRate = difficulty === 'hard' ? 2.4 : difficulty === 'easy' ? 1.3 : 1.85;

  ai.fireTimer = Math.max(0, (ai.fireTimer || 0) - dt);
  ai.missileTimer = Math.max(0, (ai.missileTimer || 0) - dt);
  ai.evadeTimer = Math.max(0, (ai.evadeTimer || 0) - dt);

  // Find nearest enemy
  let target = null;
  let bestDist = Infinity;
  for (const t of targets) {
    if (!t.alive || t.team === ai.team) continue;
    const d = ai.mesh.position.distanceTo(t.mesh.position);
    if (d < bestDist) { bestDist = d; target = t; }
  }

  // Decide between attacking vs dodging
  const groundH = getGroundHeight ? getGroundHeight(ai.mesh.position.x, ai.mesh.position.z) : 0;
  let goal = new THREE.Vector3(0, groundH + 260, 0);

  if (target) {
    // Check if player is right behind AI (threatened) -> trigger dodge!
    const aiForward = new THREE.Vector3(0, 0, -1).applyQuaternion(ai.mesh.quaternion);
    const toTarget = new THREE.Vector3().subVectors(target.mesh.position, ai.mesh.position).normalize();
    const angleToTarget = aiForward.angleTo(toTarget);

    if (ai.evadeTimer <= 0 && bestDist < 380 && angleToTarget > 2.0) {
      ai.evadeTimer = 2.4;
      ai.evadeDir = Math.random() > 0.5 ? 1 : -1;
    }

    if (ai.evadeTimer > 0) {
      // High-G break turn + climb/dive dodge
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ai.mesh.quaternion);
      goal = ai.mesh.position.clone()
        .addScaledVector(right, 300 * (ai.evadeDir || 1))
        .add(new THREE.Vector3(0, 120 * Math.sin(ai.evadeTimer * 3), 0));
    } else {
      // Lead the target slightly so AI shoots accurately
      goal.copy(target.mesh.position).add(new THREE.Vector3(0, 8, 0));

      // FIRE BACK with cannon
      if (combat && bestDist < 550 && angleToTarget < 0.32 && ai.fireTimer <= 0) {
        ai.fireTimer = difficulty === 'hard' ? 0.28 : difficulty === 'easy' ? 0.75 : 0.45;
        combat.fireBullet(ai.mesh.position.clone(), ai.mesh.quaternion.clone(), ai.id, ai.team, 460);
      }

      // FIRE BACK with missile
      if (combat && bestDist > 220 && bestDist < 900 && angleToTarget < 0.28 && ai.missileTimer <= 0) {
        ai.missileTimer = difficulty === 'hard' ? 6.5 : difficulty === 'easy' ? 14 : 9.5;
        combat.fireMissile(ai.mesh.position.clone(), ai.mesh.quaternion.clone(), ai.id, ai.team, target);
      }
    }
  }

  // Terrain collision avoidance
  if (goal.y < groundH + 110) goal.y = groundH + 180;
  if (ai.mesh.position.y < groundH + 95) goal.y = groundH + 260;

  const desiredDir = goal.sub(ai.mesh.position).normalize();
  const targetQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), desiredDir);
  ai.mesh.quaternion.slerp(targetQuat, Math.min(1, dt * turnRate));

  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(ai.mesh.quaternion);
  ai.mesh.position.addScaledVector(forward, speed * dt);
}
