import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, boxGeo, flatMaterial, lineMaterial } from './style.js';

// Mégastructure de fond : tours, escaliers impossibles, dalles flottantes, arches
// et un grand vortex de blocs. Purement décoratif (pas de collisions).

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Petit constructeur de boîtes avec transformation (rotation par lots)
class Builder {
  constructor() {
    this.geos = [];
  }

  box(min, max, matrix = null) {
    const g = boxGeo(min, max);
    if (matrix) g.applyMatrix4(matrix);
    this.geos.push(g);
    return g;
  }
}

function tower(b, r, x, z, y0) {
  const w = 3 + r() * 5;
  const d = 3 + r() * 5;
  const h = 30 + r() * 80;
  b.box([x - w / 2, y0, z - d / 2], [x + w / 2, y0 + h, z + d / 2]);
  const bands = 2 + Math.floor(r() * 4);
  for (let i = 0; i < bands; i++) {
    const y = y0 + h * (0.2 + r() * 0.75);
    const e = 0.6 + r() * 1.5;
    b.box([x - w / 2 - e, y, z - d / 2 - e], [x + w / 2 + e, y + 0.8 + r() * 2, z + d / 2 + e]);
  }
  // rainures verticales
  if (r() < 0.6) b.box([x - w / 2 - 0.2, y0 + h * 0.1, z - 0.4], [x + w / 2 + 0.2, y0 + h * 0.9, z + 0.4]);
}

function stairs(b, r, origin) {
  const n = 10 + Math.floor(r() * 16);
  const width = 3 + r() * 3;
  const rise = 0.7;
  const run = 1.1;
  // orientation aléatoire : certains escaliers montent de côté ou à l'envers
  const m = new THREE.Matrix4();
  const rot = new THREE.Euler(Math.floor(r() * 4) * Math.PI / 2, Math.floor(r() * 4) * Math.PI / 2, Math.floor(r() * 4) * Math.PI / 2);
  m.makeRotationFromEuler(rot);
  m.setPosition(origin[0], origin[1], origin[2]);
  for (let i = 0; i < n; i++) {
    b.box([-width / 2, 0, i * run], [width / 2, (i + 1) * rise, i * run + run], m);
  }
  // limon
  b.box([-width / 2 - 0.4, 0, 0], [-width / 2, n * rise + 0.6, n * run], m);
}

function slab(b, r, x, y, z) {
  const w = 8 + r() * 14;
  const d = 8 + r() * 14;
  const t = 1 + r() * 2;
  b.box([x - w / 2, y - t, z - d / 2], [x + w / 2, y, z + d / 2]);
  const k = 2 + Math.floor(r() * 6);
  for (let i = 0; i < k; i++) {
    const bw = 1 + r() * 4;
    const bd = 1 + r() * 4;
    const bh = 1 + r() * 7;
    const bx = x + (r() - 0.5) * (w - bw);
    const bz = z + (r() - 0.5) * (d - bd);
    b.box([bx - bw / 2, y, bz - bd / 2], [bx + bw / 2, y + bh, bz + bd / 2]);
  }
  // pilier qui descend dans la brume
  if (r() < 0.5) b.box([x - 1.2, y - t - 40, z - 1.2], [x + 1.2, y - t, z + 1.2]);
}

function arch(b, r, x, y, z) {
  const span = 8 + r() * 10;
  const h = 10 + r() * 14;
  const t = 1.5 + r() * 2;
  const alongX = r() < 0.5;
  const [ax, az] = alongX ? [span / 2, 0] : [0, span / 2];
  b.box([x - ax - t / 2, y, z - az - t / 2], [x - ax + t / 2, y + h, z - az + t / 2]);
  b.box([x + ax - t / 2, y, z + az - t / 2], [x + ax + t / 2, y + h, z + az + t / 2]);
  b.box([x - ax - t, y + h, z - az - t], [x + ax + t, y + h + t, z + az + t]);
}

// Vortex : anneaux de blocs en spirale, comme un tunnel qui tourne
function vortex(b, r, centre, axisDir) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axisDir);
  const rings = 7;
  for (let k = 0; k < rings; k++) {
    const radius = 9 + k * 1.6;
    const count = 30 + k * 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + k * 0.35;
      const len = 2 + r() * 4;
      const m = new THREE.Matrix4();
      const local = new THREE.Matrix4().makeRotationZ(a + 0.4);
      const pos = new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, -k * 3 + r() * 1.5);
      pos.applyQuaternion(q).add(centre);
      m.compose(pos, q.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(local)), new THREE.Vector3(1, 1, 1));
      b.box([-0.8, -0.6, -len / 2], [0.8, 0.6 + r() * 1.2, len / 2], m);
    }
  }
}

export function buildDeco(room, palette) {
  const r = rng(1000 + room.numero * 7919);
  const b = new Builder();
  const cen = new THREE.Vector3(...(room.centre || [0, 0, 0]));

  // zone jouable à éviter
  const bounds = new THREE.Box3();
  for (const bl of room.blocs) {
    bounds.expandByPoint(new THREE.Vector3(bl[0], bl[1], bl[2]));
    bounds.expandByPoint(new THREE.Vector3(bl[3], bl[4], bl[5]));
  }
  bounds.expandByScalar(14);

  const count = 70;
  for (let i = 0; i < count; i++) {
    const before = b.geos.length;
    const a = r() * Math.PI * 2;
    const dist = 34 + r() * 110;
    const x = cen.x + Math.cos(a) * dist;
    const z = cen.z + Math.sin(a) * dist;
    const y = cen.y + (r() - 0.55) * 70;
    const t = r();
    if (t < 0.3) tower(b, r, x, z, y - 40);
    else if (t < 0.55) stairs(b, r, [x, y, z]);
    else if (t < 0.85) slab(b, r, x, y, z);
    else arch(b, r, x, y, z);
    // si l'élément touche la zone jouable, on l'enlève
    const added = b.geos.slice(before);
    const hits = added.some((g) => {
      g.computeBoundingBox();
      return g.boundingBox.intersectsBox(bounds);
    });
    if (hits) {
      added.forEach((g) => g.dispose());
      b.geos.length = before;
    }
  }

  // le grand vortex, au loin, tourné vers la salle
  const dir = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.6, r() - 0.5).normalize();
  const vcen = cen.clone().add(dir.clone().multiplyScalar(95 + r() * 25));
  vortex(b, r, vcen, dir.clone().negate());

  const group = new THREE.Group();
  const geos = b.geos.map((g) => paint(g, palette.faces, 1));
  const merged = mergeGeometries(geos);
  group.add(new THREE.Mesh(merged, flatMaterial()));
  const edges = mergeGeometries(b.geos.map((g) => new THREE.EdgesGeometry(g, 20)));
  group.add(new THREE.LineSegments(edges, lineMaterial(palette.ligne, 0.35)));
  b.geos.forEach((g) => g.dispose());
  return group;
}
