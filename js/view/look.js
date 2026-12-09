import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);

// Caméra à la première personne dont le "haut" suit la gravité du joueur.
// `base` = rotation qui amène l'axe Y du monde sur le haut du joueur.
// Lors d'un changement de gravité, la vue pivote en douceur vers la nouvelle base.
export class Look {
  constructor(camera) {
    this.camera = camera;
    this.yaw = 0;
    this.pitch = 0;
    this.base = new THREE.Quaternion();
    this.shown = new THREE.Quaternion();
    this.sensitivity = 0.0022;
    this.eye = new THREE.Vector3();
    this.tmpQ = new THREE.Quaternion();
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
  }

  static upOf(gVec) {
    return new THREE.Vector3(-gVec[0], -gVec[1], -gVec[2]);
  }

  reset(gVec, yawDeg, eye) {
    this.base.setFromUnitVectors(Y, Look.upOf(gVec));
    this.shown.copy(this.base);
    this.yaw = (yawDeg * Math.PI) / 180;
    this.pitch = 0;
    if (eye) this.eye.set(...eye);
  }

  setGravity(gVec) {
    const curUp = Y.clone().applyQuaternion(this.base);
    const newUp = Look.upOf(gVec);
    const q = new THREE.Quaternion();
    if (curUp.dot(newUp) < -0.99) {
      // demi-tour : on bascule autour de l'axe "droite" de la caméra
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.full(this.base));
      q.setFromAxisAngle(right, Math.PI);
    } else {
      q.setFromUnitVectors(curUp, newUp);
    }
    this.base.premultiply(q);
    this.base.normalize();
  }

  look(dx, dy) {
    this.yaw -= dx * this.sensitivity;
    this.pitch -= dy * this.sensitivity;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch));
  }

  local() {
    this.euler.set(this.pitch, this.yaw, 0, 'YXZ');
    return this.tmpQ.setFromEuler(this.euler);
  }

  full(base) {
    return base.clone().multiply(this.local());
  }

  update(dt, eyeTarget, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 7);
    this.shown.slerp(this.base, k);
    if (snap) this.eye.set(...eyeTarget);
    else this.eye.lerp(new THREE.Vector3(...eyeTarget), 1 - Math.exp(-dt * 18));
    this.camera.position.copy(this.eye);
    this.camera.quaternion.copy(this.full(this.shown));
  }

  // Direction du regard "logique" (sur la base cible, sans l'animation)
  forward() {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.full(this.base)).toArray();
  }

  // Direction de déplacement souhaitée dans le plan du sol
  wish(f, s) {
    const yq = new THREE.Quaternion().setFromAxisAngle(Y, this.yaw);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(yq).applyQuaternion(this.base);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(yq).applyQuaternion(this.base);
    const v = fwd.multiplyScalar(f).add(right.multiplyScalar(s));
    if (v.lengthSq() > 0) v.normalize();
    return v.toArray();
  }
}
