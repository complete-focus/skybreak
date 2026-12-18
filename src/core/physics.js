import * as THREE from 'three';

export class FlightPhysics {
  constructor(spec) {
    this.spec = spec;
    this.speed = spec.maxSpeed * 0.55;
    this.throttle = 0.6;
    this.gearDown = false;
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
  }

  update(mesh, input, dt, arcade = true) {
    const s = this.spec;

    // Fast, responsive speed control (Shift = boost, Ctrl = slow down)
    if (input.thrust) this.throttle = Math.min(1.15, this.throttle + dt * 1.15);
    if (input.brake) this.throttle = Math.max(0.2, this.throttle - dt * 1.25);

    const targetSpeed = s.maxSpeed * this.throttle * (this.gearDown ? 0.72 : 1.0);
    const accelRate = s.accel * 1.65;
    this.speed += Math.sign(targetSpeed - this.speed) * Math.min(Math.abs(targetSpeed - this.speed), accelRate * dt);

    // Much easier, snappier maneuvering
    const turnScale = arcade ? 1.35 : 0.95;
    const pitchRate = input.pitch * s.turn * turnScale;
    const rollRate = input.roll * (s.turn * 1.65) * turnScale;
    const yawRate = input.yaw * (s.turn * 0.95) * turnScale;

    const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchRate * dt);
    const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rollRate * dt);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRate * dt);

    mesh.quaternion.multiply(qYaw).multiply(qRoll).multiply(qPitch).normalize();

    // Strong arcade auto-leveling when you let go of A/D
    if (arcade && Math.abs(input.roll) < 0.05) {
      const euler = new THREE.Euler().setFromQuaternion(mesh.quaternion, 'YXZ');
      euler.z *= Math.max(0, 1 - dt * 2.8);
      mesh.quaternion.setFromEuler(euler);
    }

    // Smooth forward flight with no punishing stall drop
    this.forward.set(0, 0, -1).applyQuaternion(mesh.quaternion).normalize();
    this.velocity.copy(this.forward).multiplyScalar(this.speed);
    mesh.position.addScaledVector(this.velocity, dt);

    if (mesh.position.y > 1600) mesh.position.y = 1600;
  }
}
