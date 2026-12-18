import * as THREE from 'three';
import { LIVERIES } from '../config/aircraft.js';

export function buildFighterJet(spec, liveryKey = 'steel') {
  const liv = LIVERIES[liveryKey] || LIVERIES.steel;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: liv.body, metalness: 0.65, roughness: 0.28 });
  const wingMat = new THREE.MeshStandardMaterial({ color: liv.wing, metalness: 0.5, roughness: 0.38 });
  const accentMat = new THREE.MeshStandardMaterial({ color: liv.accent, metalness: 0.35, roughness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.4, roughness: 0.6 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9, metalness: 0.95, roughness: 0.08, transparent: true, opacity: 0.78
  });

  // Sculpted main fuselage (tapered cylinder)
  const fuseGeo = new THREE.CylinderGeometry(0.68, 0.95, 11.2, 12);
  fuseGeo.rotateX(Math.PI / 2);
  fuseGeo.scale(1.15, 0.68, 1);
  const fuselage = new THREE.Mesh(fuseGeo, bodyMat);
  group.add(fuselage);

  // Sharp radome nose cone
  const noseGeo = new THREE.ConeGeometry(0.72, 4.4, 12);
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(1.1, 0.72, 1);
  const nose = new THREE.Mesh(noseGeo, darkMat);
  nose.position.z = -7.6;
  group.add(nose);

  // Side air intakes
  const intakeGeo = new THREE.BoxGeometry(0.7, 0.65, 4.2);
  const intakeL = new THREE.Mesh(intakeGeo, wingMat);
  intakeL.position.set(-1.15, -0.1, -1.8);
  const intakeR = intakeL.clone();
  intakeR.position.x = 1.15;
  group.add(intakeL, intakeR);

  // Tinted bubble canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10), canopyMat);
  canopy.scale.set(0.82, 0.68, 2.7);
  canopy.position.set(0, 0.52, -2.5);
  group.add(canopy);

  // Swept wings built with ExtrudeGeometry for a real jet silhouette
  const wingShape = new THREE.Shape();
  const span = spec.shape === 'delta' ? 5.6 : spec.shape === 'twin' ? 6.8 : 6.2;
  const sweep = spec.shape === 'forward' ? -1.4 : spec.shape === 'delta' ? 3.8 : 2.6;
  wingShape.moveTo(0, -2.2);
  wingShape.lineTo(span, sweep - 0.6);
  wingShape.lineTo(span, sweep + 0.9);
  wingShape.lineTo(0, 2.4);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.position.set(0.8, 0.0, 0.3);
  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.position.x = -0.8;
  group.add(leftWing, rightWing);

  // Under-wing missiles
  const mslGeo = new THREE.CylinderGeometry(0.09, 0.09, 2.1, 6);
  mslGeo.rotateX(Math.PI / 2);
  const mslMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, emissive: 0xef4444, emissiveIntensity: 0.25 });
  [-3.8, 3.8, -2.4, 2.4].forEach((x) => {
    const m = new THREE.Mesh(mslGeo, mslMat);
    m.position.set(x, -0.32, 0.8);
    group.add(m);
  });

  // Wingtip accent rails
  const railGeo = new THREE.BoxGeometry(0.18, 0.2, 1.9);
  const railL = new THREE.Mesh(railGeo, accentMat);
  railL.position.set(-span - 0.8, 0.0, sweep - 0.05 + 0.3);
  const railR = railL.clone();
  railR.position.x = span + 0.8;
  group.add(railL, railR);

  // Canted twin tail fins
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.8, 2.2);
  finShape.lineTo(2.7, 2.2);
  finShape.lineTo(1.8, 0);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: false });
  finGeo.rotateY(Math.PI / 2);

  const finL = new THREE.Mesh(finGeo, accentMat);
  finL.position.set(-0.95, 0.35, 3.2);
  finL.rotation.z = 0.28;
  const finR = finL.clone();
  finR.position.x = 0.95;
  finR.rotation.z = -0.28;
  group.add(finL, finR);

  // Horizontal stabilizers
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 1.6), wingMat);
  hStab.position.set(0, 0.0, 4.4);
  group.add(hStab);

  // Twin engine nozzles + glowing afterburners
  const nozzleGeo = new THREE.CylinderGeometry(0.42, 0.36, 0.9, 10);
  nozzleGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.38, 2.6, 10);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });

  const afterburnerGroup = new THREE.Group();
  afterburnerGroup.name = 'afterburner';
  [-0.55, 0.55].forEach((x) => {
    const noz = new THREE.Mesh(nozzleGeo, darkMat);
    noz.position.set(x, 0, 5.7);
    group.add(noz);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(x, 0, 7.1);
    afterburnerGroup.add(flame);
  });
  group.add(afterburnerGroup);

  // Landing gear
  const gear = new THREE.Group();
  gear.name = 'gear';
  gear.visible = false;
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  [[0, -1.0, -4.0], [-2.0, -1.0, 1.0], [2.0, -1.0, 1.0]].forEach(([x, y, z]) => {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(x, y, z);
    gear.add(w);
  });
  group.add(gear);

  return group;
}
