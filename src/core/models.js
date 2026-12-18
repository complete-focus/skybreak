import * as THREE from 'three';
import { LIVERIES } from '../config/aircraft.js';

export function buildFighterJet(spec, liveryKey = 'steel') {
  const liv = LIVERIES[liveryKey] || LIVERIES.steel;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: liv.body, metalness: 0.55, roughness: 0.32 });
  const wingMat = new THREE.MeshStandardMaterial({ color: liv.wing, metalness: 0.45, roughness: 0.4 });
  const accentMat = new THREE.MeshStandardMaterial({ color: liv.accent, metalness: 0.35, roughness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.4, roughness: 0.6 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8, metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.78
  });

  // Fuselage (slightly varied per role)
  const fuseLen = spec.shape === 'gunship' ? 12.2 : spec.shape === 'delta' ? 12.8 : 10.8;
  const fuseWidth = spec.shape === 'twin' || spec.shape === 'gunship' ? 1.45 : 1.05;
  const fuseGeo = new THREE.CylinderGeometry(0.65, 0.92, fuseLen, 12);
  fuseGeo.rotateX(Math.PI / 2);
  fuseGeo.scale(fuseWidth, 0.7, 1);
  group.add(new THREE.Mesh(fuseGeo, bodyMat));

  // Nose cone
  const noseLen = spec.shape === 'delta' || spec.shape === 'delta_tall' ? 5.2 : 3.8;
  const noseGeo = new THREE.ConeGeometry(0.68 * fuseWidth, noseLen, 12);
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(1, 0.72, 1);
  const nose = new THREE.Mesh(noseGeo, darkMat);
  nose.position.z = -fuseLen / 2 - noseLen / 2 + 0.4;
  group.add(nose);

  // Canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), canopyMat);
  canopy.scale.set(0.85, 0.72, 2.5);
  canopy.position.set(0, 0.52, -2.2);
  group.add(canopy);

  // Side intakes
  const intakeGeo = new THREE.BoxGeometry(0.65, 0.6, 3.8);
  [-1.05 * fuseWidth, 1.05 * fuseWidth].forEach(x => {
    const iMesh = new THREE.Mesh(intakeGeo, wingMat);
    iMesh.position.set(x, -0.05, -1.6);
    group.add(iMesh);
  });

  // Main wings based on unique shape
  const wingShape = new THREE.Shape();
  if (spec.shape === 'straight' || spec.shape === 'gunship') {
    const span = spec.shape === 'gunship' ? 7.8 : 6.4;
    wingShape.moveTo(0, -1.4);
    wingShape.lineTo(span, -0.8);
    wingShape.lineTo(span, 1.0);
    wingShape.lineTo(0, 1.8);
  } else if (spec.shape === 'delta' || spec.shape === 'delta_tall') {
    wingShape.moveTo(0, -3.4);
    wingShape.lineTo(5.6, 3.8);
    wingShape.lineTo(0, 4.1);
  } else if (spec.shape === 'forward') {
    wingShape.moveTo(0, -0.5);
    wingShape.lineTo(6.2, -3.2);
    wingShape.lineTo(6.2, -1.6);
    wingShape.lineTo(0, 2.2);
  } else if (spec.shape === 'stealth') {
    wingShape.moveTo(0, -2.6);
    wingShape.lineTo(6.6, 1.8);
    wingShape.lineTo(5.4, 3.4);
    wingShape.lineTo(0, 2.8);
  } else {
    wingShape.moveTo(0, -2.0);
    wingShape.lineTo(6.2, 1.8);
    wingShape.lineTo(6.2, 3.0);
    wingShape.lineTo(0, 2.1);
  }
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
  wingGeo.rotateX(Math.PI / 2);
  const wingR = new THREE.Mesh(wingGeo, wingMat);
  wingR.position.set(0.65 * fuseWidth, 0, 0.2);
  const wingL = wingR.clone();
  wingL.scale.x = -1;
  wingL.position.x = -0.65 * fuseWidth;
  group.add(wingL, wingR);

  // Forward canards for canard / forward / triwing jets
  if (spec.shape === 'canard' || spec.shape === 'forward' || spec.shape === 'triwing') {
    const cGeo = new THREE.BoxGeometry(4.2, 0.12, 1.1);
    const canard = new THREE.Mesh(cGeo, accentMat);
    canard.position.set(0, 0.12, -3.7);
    group.add(canard);
  }

  // Twin tail booms for heavy fighter
  if (spec.shape === 'twin') {
    const boomGeo = new THREE.BoxGeometry(0.65, 0.65, 6.2);
    [-2.4, 2.4].forEach(x => {
      const boom = new THREE.Mesh(boomGeo, bodyMat);
      boom.position.set(x, 0.1, 3.0);
      group.add(boom);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.4, 1.8), accentMat);
      fin.position.set(x, 1.2, 5.1);
      group.add(fin);
    });
  } else if (spec.shape === 'stealth' || spec.shape === 'triwing') {
    const finGeo = new THREE.BoxGeometry(0.16, 2.3, 2.2);
    const fL = new THREE.Mesh(finGeo, accentMat);
    fL.position.set(-1.1, 1.15, 3.8);
    fL.rotation.z = 0.32;
    const fR = fL.clone();
    fR.position.x = 1.1;
    fR.rotation.z = -0.32;
    group.add(fL, fR);
  } else {
    const tall = spec.shape === 'delta_tall' ? 3.1 : 2.3;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, tall, 2.1), accentMat);
    fin.position.set(0, tall / 2 + 0.1, 4.0);
    group.add(fin);
  }

  // Horizontal stabilizers (skipped on pure deltas)
  if (spec.shape !== 'delta' && spec.shape !== 'delta_tall') {
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 1.4), wingMat);
    hStab.position.set(0, 0, fuseLen / 2 - 0.8);
    group.add(hStab);
  }

  // Glowing twin afterburners
  const abGroup = new THREE.Group();
  abGroup.name = 'afterburner';
  const flameGeo = new THREE.ConeGeometry(0.36, 2.6, 10);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
  [-0.5, 0.5].forEach(x => {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.8, 10).rotateX(Math.PI / 2), darkMat);
    noz.position.set(x, 0, fuseLen / 2 + 0.2);
    group.add(noz);
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.set(x, 0, fuseLen / 2 + 1.5);
    abGroup.add(f);
  });
  group.add(abGroup);

  // Landing gear
  const gear = new THREE.Group();
  gear.name = 'gear';
  gear.visible = false;
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10).rotateZ(Math.PI / 2);
  [[0, -1.0, -3.6], [-2.0, -1.0, 1.0], [2.0, -1.0, 1.0]].forEach(([x, y, z]) => {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(x, y, z);
    gear.add(w);
  });
  group.add(gear);

  return group;
}
