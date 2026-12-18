import * as THREE from 'three';
import { LIVERIES } from '../config/aircraft.js';

export function buildFighterJet(spec, liveryKey = 'steel') {
  const liv = LIVERIES[liveryKey] || LIVERIES.steel;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: liv.body, metalness: 0.55, roughness: 0.35 });
  const wingMat = new THREE.MeshStandardMaterial({ color: liv.wing, metalness: 0.45, roughness: 0.45 });
  const accentMat = new THREE.MeshStandardMaterial({ color: liv.accent, metalness: 0.3, roughness: 0.4 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.9, roughness: 0.1, transparent: true, opacity: 0.72 });
  const exhaustMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Fuselage
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 10.5), bodyMat);
  group.add(fuselage);

  // Nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.8, 8), bodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -7.1;
  group.add(nose);

  // Canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 8), canopyMat);
  canopy.scale.set(0.9, 0.75, 2.3);
  canopy.position.set(0, 0.65, -2.1);
  group.add(canopy);

  // Main wings by silhouette
  const wingSpan = spec.shape === 'delta' ? 8.5 : spec.shape === 'twin' ? 11.5 : 10.2;
  const wingChord = spec.shape === 'delta' ? 4.8 : 2.8;
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(wingSpan / 2, 0.22, wingChord), wingMat);
  leftWing.position.set(-wingSpan / 4 - 0.5, -0.05, 0.6);
  const rightWing = leftWing.clone();
  rightWing.position.x = wingSpan / 4 + 0.5;
  if (spec.shape === 'swept' || spec.shape === 'stealth') {
    leftWing.rotation.y = 0.28;
    rightWing.rotation.y = -0.28;
  } else if (spec.shape === 'forward') {
    leftWing.rotation.y = -0.25;
    rightWing.rotation.y = 0.25;
  }
  group.add(leftWing, rightWing);

  // Wingtip accent stripes
  const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 1.6), accentMat);
  tipL.position.set(-wingSpan / 2 - 0.4, 0, 1.0);
  const tipR = tipL.clone();
  tipR.position.x = wingSpan / 2 + 0.4;
  group.add(tipL, tipR);

  // Tail fins
  const finGeo = new THREE.BoxGeometry(0.2, 2.3, 2.1);
  if (spec.shape === 'twin' || spec.shape === 'stealth') {
    const finL = new THREE.Mesh(finGeo, accentMat);
    finL.position.set(-0.95, 1.25, 3.8);
    finL.rotation.z = 0.22;
    const finR = finL.clone();
    finR.position.x = 0.95;
    finR.rotation.z = -0.22;
    group.add(finL, finR);
  } else {
    const fin = new THREE.Mesh(finGeo, accentMat);
    fin.position.set(0, 1.35, 3.9);
    group.add(fin);
  }

  // Horizontal stabilizers
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 1.5), wingMat);
  hStab.position.set(0, 0, 4.3);
  group.add(hStab);

  // Afterburner glow
  const glow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 10), exhaustMat);
  glow.rotation.x = Math.PI / 2;
  glow.position.z = 6.2;
  glow.name = 'afterburner';
  group.add(glow);

  // Landing gear (toggled with G)
  const gear = new THREE.Group();
  gear.name = 'gear';
  gear.visible = false;
  const strutMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 8);
  wheelGeo.rotateZ(Math.PI / 2);
  [[0, -1.1, -3.5], [-1.8, -1.1, 1.2], [1.8, -1.1, 1.2]].forEach(([x, y, z]) => {
    const w = new THREE.Mesh(wheelGeo, strutMat);
    w.position.set(x, y, z);
    gear.add(w);
  });
  group.add(gear);

  return group;
}
