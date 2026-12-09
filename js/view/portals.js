import * as THREE from 'three';

// Portails non-euclidiens : chaque portail affiche, en temps réel, ce que l'on verrait
// à travers son jumeau. La scène est rendue depuis une caméra virtuelle dans une texture,
// puis plaquée sur le portail en coordonnées d'écran.

const vert = /* glsl */ `
  void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 res;
  uniform float time;
  void main() {
    vec2 uv = gl_FragCoord.xy / res;
    vec4 c = texture2D(map, uv);
    gl_FragColor = vec4(c.rgb, 1.0);
    #include <colorspace_fragment>
  }`;

function portalMatrix(p) {
  const m = new THREE.Matrix4().makeRotationY(p.yaw);
  m.setPosition(p.pos[0], p.pos[1], p.pos[2]);
  return m;
}

export class PortalView {
  constructor(renderer, scene, sim) {
    this.renderer = renderer;
    this.scene = scene;
    this.items = [];
    this.vcam = new THREE.PerspectiveCamera();
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    for (const p of sim.portals) {
      const rt = new THREE.WebGLRenderTarget(Math.max(2, size.x), Math.max(2, size.y));
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: rt.texture }, res: { value: size.clone() }, time: { value: 0 } },
        vertexShader: vert,
        fragmentShader: frag,
      });
      const geo = new THREE.PlaneGeometry(2, 3);
      geo.translate(0, 1.5, 0);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.applyMatrix4(portalMatrix(p));
      scene.add(mesh);
      // halo du cadre
      const glow = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }),
      );
      glow.applyMatrix4(portalMatrix(p));
      scene.add(glow);
      this.items.push({ p, rt, mat, mesh, glow, M: portalMatrix(p) });
    }
    for (const it of this.items) it.partner = this.items.find((o) => o.p === it.p.partner);
  }

  resize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    for (const it of this.items) {
      it.rt.setSize(size.x, size.y);
      it.mat.uniforms.res.value.copy(size);
    }
  }

  render(camera) {
    if (!this.items.length) return;
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const flip = new THREE.Matrix4().makeRotationY(Math.PI);
    const r = this.renderer;
    for (const it of this.items) {
      it.mesh.geometry.computeBoundingSphere();
      const sphere = it.mesh.geometry.boundingSphere.clone().applyMatrix4(it.mesh.matrixWorld);
      // on ne calcule que les portails visibles, vus de face, et pas trop loin
      const toCam = new THREE.Vector3().subVectors(camera.position, new THREE.Vector3(...it.p.pos));
      const facing = toCam.x * it.p.n[0] + toCam.z * it.p.n[2] > -0.2;
      if (!facing || !frustum.intersectsSphere(sphere) || toCam.length() > 60) continue;

      const P = it.partner;
      // caméra virtuelle = jumeau * demi-tour * inverse(portail) * caméra
      const m = new THREE.Matrix4()
        .multiply(P.M)
        .multiply(flip)
        .multiply(it.M.clone().invert())
        .multiply(camera.matrixWorld);
      m.decompose(this.vcam.position, this.vcam.quaternion, this.vcam.scale);
      this.vcam.projectionMatrix.copy(camera.projectionMatrix);
      this.vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      this.vcam.updateMatrixWorld(true);

      // on coupe tout ce qui est derrière le portail jumeau
      const n = new THREE.Vector3(P.p.n[0], 0, P.p.n[2]);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...P.p.pos));
      plane.constant -= 0.01;

      it.mesh.visible = false;
      P.mesh.visible = false;
      r.clippingPlanes = [plane];
      r.setRenderTarget(it.rt);
      r.render(this.scene, this.vcam);
      r.setRenderTarget(null);
      r.clippingPlanes = [];
      it.mesh.visible = true;
      P.mesh.visible = true;
    }
  }

  dispose() {
    for (const it of this.items) {
      it.mesh.removeFromParent();
      it.glow.removeFromParent();
      it.rt.dispose();
      it.mat.dispose();
      it.mesh.geometry.dispose();
    }
    this.items = [];
  }
}
