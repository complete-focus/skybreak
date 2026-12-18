import * as THREE from 'three';

export class FlightPhysics {
  constructor(spec) {
    this.spec = spec;
    this.speed = spec.maxSpeed * 0.45;
    this.throttle = 0.55;
    this.gearDown = false;
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
  }

  update(mesh, input, dt, arcade = true) {
    const s = this.spec;
    // Throttle control
    if (input.thrust) this.throttle = Math.min(1, this.throttle + dt * 0.7);
    if (input.brake) this.throttle = Math.max(0.15, this.throttle - dt * 0.8);

    const targetSpeed = s.maxSpeed * this.throttle * (this.gearDown ? 0.65 : 1.0);
    const accelRate = targetSpeed > this.speed ? s.accel : s.accel * 0.75;
    this.speed += Math.sign(targetSpeed - this.speed) * Math.min(Math.abs(targetSpeed - this.speed), accelRate * dt);

    // Pitch / Roll / Yaw
    const turnScale = arcade ? 1.0 : 0.78;
    const stallFactor = this.speed < 65 ? 0.45 : 1.0;
    const pitchRate = input.pitch * s.turn * turnScale * stallFactor;
    const rollRate = input.roll * (s.turn * 1.45) * turnScale;
    const yawRate = input.yaw * (s.turn * 0.55);

    const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchRate * dt);
    const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rollRate * dt);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRate * dt);

    mesh.quaternion.multiply(qRoll).multiply(qPitch).multiply(qYaw).normalize();

    // Gentle auto-leveling in arcade mode
    if (arcade && Math.abs(input.roll) < 0.05) {
      const euler = new THREE.Euler().setFromQuaternion(mesh.quaternion, 'YXZ');
      euler.z *= Math.max(0, 1 - dt * 1.1);
      mesh.quaternion.setFromEuler(euler);
    }

    // Forward movement + mild gravity when stalling
    this.forward.set(0, 0, -1).applyQuaternion(mesh.quaternion).normalize();
    this.velocity.copy(this.forward).multiplyScalar(this.speed);
    if (this.speed < 75) this.velocity.y -= (75 - this.speed) * 0.6;

    mesh.position.addScaledVector(this.velocity, dt);

    // Soft ceiling
    if (mesh.position.y > 1600) mesh.position.y = 1600;
  }
}
