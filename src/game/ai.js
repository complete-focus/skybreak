import * as THREE from 'three';

export function updateAIJet(ai, targets, dt, difficulty = 'medium') {
  if (!ai.alive) return;
  const speed = difficulty === 'hard' ? 165 : difficulty === 'easy' ? 115 : 140;
  const turnRate = difficulty === 'hard' ? 2.1 : difficulty === 'easy' ? 1.1 : 1.55;

  // Find nearest opposing aircraft
  let nearest = null;
  let bestDist = Infinity;
  for (const t of targets) {
    if (!t.alive || t.team === ai.team) continue;
    const d = ai.mesh.position.distanceTo(t.mesh.position);
    if (d < bestDist) { bestDist = d; nearest = t; }
  }

  let goal = new THREE.Vector3(0, 260, 0);
  if (nearest) goal.copy(nearest.mesh.position);
  if (ai.mesh.position.y < 120) goal.y = 260;

  const toGoal = goal.sub(ai.mesh.position).normalize();
  const targetQuat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, -1), toGoal
  );
  ai.mesh.quaternion.slerp(targetQuat, Math.min(1, dt * turnRate));

  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(ai.mesh.quaternion);
  ai.mesh.position.addScaledVector(forward, speed * dt);
}
