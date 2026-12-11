import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, boxGeo, flatMaterial, lineMaterial, GRAV_COLORS, panelTexture, stripeTexture } from './style.js';
import { buildDeco } from './deco.js';
import { gravityKey, bodyBox } from '../core/sim.js';

const tmpBox = new THREE.Box3();
const panelTex = panelTexture();
const stripeTex = stripeTexture();

function edgesOf(geo, color, opacity) {
  return new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), lineMaterial(color, opacity));
}

// Gravité donnée par un panneau : vers la face exposée (celle qui regarde le centre de la pièce)
export function panelGravity(p, centre) {
  const size = [0, 1, 2].map((i) => p.max[i] - p.min[i]);
  const thin = size.indexOf(Math.min(...size));
  const c = (p.min[thin] + p.max[thin]) / 2;
  const sign = c > centre[thin] ? 1 : -1;
  return `${sign > 0 ? '+' : '-'}${'xyz'[thin]}`;
}

export class RoomView {
  constructor(scene, room, sim) {
    this.scene = scene;
    this.room = room;
    this.sim = sim;
    this.group = new THREE.Group();
    scene.add(this.group);
    const pal = room.palette;

    // ---- Architecture fixe (fusionnée)
    const statics = [...sim.statics, ...sim.frames];
    const geos = statics.map((s) => {
      // la deuxième palette (Vestibule transformé) s'applique au-delà de x = 50
      const pp = room.paletteB && s.min[0] > 50 ? room.paletteB : pal;
      return paint(boxGeo(s.min, s.max), pp.faces, 0.97 + ((s.min[0] * 7 + s.min[2] * 13) % 5) * 0.01);
    });
    if (geos.length) {
      this.group.add(new THREE.Mesh(mergeGeometries(geos), flatMaterial()));
      this.group.add(new THREE.LineSegments(mergeGeometries(geos.map((g) => new THREE.EdgesGeometry(g, 20))), lineMaterial(pal.ligne, 0.6)));
    }
    this.group.add(buildDeco(room, pal));

    // ---- Panneaux de gravité
    this.panels = sim.panels.map((p) => {
      const key = panelGravity(p, room.centre || [0, 0, 0]);
      const g = boxGeo(p.min, p.max);
      const mat = new THREE.MeshBasicMaterial({ color: GRAV_COLORS[key], map: panelTex });
      const m = new THREE.Mesh(g, mat);
      m.add(edgesOf(g, 0xffffff, 0.9));
      this.group.add(m);
      return { mesh: m, mat, key, base: new THREE.Color(GRAV_COLORS[key]) };
    });

    // ---- Plaques
    this.plates = sim.plates.map((pl) => {
      const g = paint(boxGeo(pl.min, pl.max), 0x4a4560);
      const m = new THREE.Mesh(g, flatMaterial());
      // anneau lumineux légèrement décollé
      const inner = { min: [...pl.min], max: [...pl.max] };
      for (let i = 0; i < 3; i++) {
        if (i === pl.normal.axis) continue;
        inner.min[i] += 0.25;
        inner.max[i] -= 0.25;
      }
      if (pl.normal.sign > 0) inner.max[pl.normal.axis] += 0.02;
      else inner.min[pl.normal.axis] -= 0.02;
      // lourde = ambre (veut un cube immense), légère = cyan (veut un cube minuscule)
      const base = pl.lourde ? 0xe0a458 : pl.legere ? 0x6fd3e6 : 0x8a86a8;
      const glowMat = new THREE.MeshBasicMaterial({ color: base });
      const glow = new THREE.Mesh(boxGeo(inner.min, inner.max), glowMat);
      m.add(glow);
      m.add(edgesOf(g, pal.ligne, 0.8));
      this.group.add(m);
      return { mesh: m, glowMat, base, ref: pl };
    });

    // ---- Portes
    this.doors = sim.doors.map((d) => {
      const g = boxGeo([0, 0, 0].map((_, i) => -(d.max[i] - d.min[i]) / 2), [0, 0, 0].map((_, i) => (d.max[i] - d.min[i]) / 2));
      paint(g, 0xf2b6a0);
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, map: stripeTex });
      const m = new THREE.Mesh(g, mat);
      m.add(edgesOf(g, pal.ligne, 0.8));
      this.group.add(m);
      return { mesh: m, ref: d };
    });

    // ---- Blocs quantiques
    this.quantums = sim.quantums.map((q) => {
      const g = boxGeo(q.min, q.max);
      const color = q.mode === 'vu' ? 0xbfe9ff : 0xffc2ec;
      paint(g, color);
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(g, mat);
      const lines = edgesOf(g, q.mode === 'vu' ? 0x2b6b9a : 0x9a2b7a, 0.9);
      m.add(lines);
      this.group.add(m);
      return { mesh: m, mat, lines, ref: q, box3: new THREE.Box3(new THREE.Vector3(...q.min), new THREE.Vector3(...q.max)) };
    });

    // ---- Cubes
    this.cubes = sim.cubes.map((c) => {
      const grp = new THREE.Group();
      const g = new THREE.BoxGeometry(0.8, 0.8, 0.8);
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
      const m = new THREE.Mesh(g, mat);
      grp.add(m);
      grp.add(edgesOf(g, 0x2a2233, 0.9));
      let band = null;
      if (c.echelle) {
        // noyau clair : ce cube grandit quand on l'éloigne et rapetisse quand on le rapproche
        const core = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        grp.add(core);
        grp.add(edgesOf(new THREE.BoxGeometry(0.86, 0.86, 0.86), 0xffffff, 0.9));
      }
      if (c.mode === 'suiveur') {
        // cube blanc avec une bande de la couleur de sa gravité actuelle
        band = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.2, 0.84), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        grp.add(band);
      }
      this.group.add(grp);
      return { group: grp, mesh: m, band, ref: c, key: null };
    });

    // ---- Enregistreur et écho
    if (sim.recorder) {
      const r = sim.recorder;
      const g = paint(boxGeo(r.min, [r.max[0], r.max[1] - 0.05, r.max[2]]), 0xd9d2ea);
      const ped = new THREE.Mesh(g, flatMaterial());
      ped.add(edgesOf(g, pal.ligne, 0.8));
      this.group.add(ped);
      this.orbMat = new THREE.MeshBasicMaterial({ color: 0x8fe3ff });
      this.orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), this.orbMat);
      this.orb.position.set((r.min[0] + r.max[0]) / 2, r.max[1] + 0.35, (r.min[2] + r.max[2]) / 2);
      this.group.add(this.orb);
    }
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.38, depthWrite: false });
    this.ghost = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 4, 10), this.ghostMat);
    this.ghost.visible = false;
    this.group.add(this.ghost);

    // ---- Illusions (perspective forcée) : fragments épars + anneau du point de vue
    this.illusions = sim.illusions.map((il) => {
      const frags = il.boxes.map((b, i) => {
        const half = [0, 1, 2].map((a) => (b.max[a] - b.min[a]) / 2);
        const g = paint(boxGeo(half.map((h) => -h), half), pal.faces, 1);
        const m = new THREE.Mesh(g, flatMaterial());
        m.add(edgesOf(g, pal.ligne, 0.8));
        this.group.add(m);
        return { mesh: m, f: il.frags[i] };
      });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Group();
      const outer = il.rayon * 0.8;
      const r1 = new THREE.Mesh(new THREE.RingGeometry(outer - 0.09, outer, 48), ringMat);
      const r2 = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.14, 24), ringMat);
      r1.rotation.x = r2.rotation.x = -Math.PI / 2;
      ring.add(r1, r2);
      ring.position.set(il.repere[0], il.repere[1] + 0.03, il.repere[2]);
      this.group.add(ring);
      return { ref: il, frags, ring, ringMat };
    });

    // ---- Sortie
    if (sim.exit) {
      const e = sim.exit;
      const g = boxGeo(e.min, e.max);
      this.exitMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
      const m = new THREE.Mesh(g, this.exitMat);
      m.add(edgesOf(g, 0xffffff, 1));
      this.group.add(m);
      // particules lumineuses
      const n = 60;
      const pos = new Float32Array(n * 3);
      this.exitParticles = { n, pos, min: e.min, max: e.max, speed: Array.from({ length: n }, () => 0.3 + Math.random() * 0.6) };
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = e.min[k] + Math.random() * (e.max[k] - e.min[k]);
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.exitPoints = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9 }));
      this.group.add(this.exitPoints);
    }
  }

  // Quels blocs quantiques sont regardés par la caméra ?
  computeObservation(camera, eye) {
    const frustum = new THREE.Frustum();
    const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(m);
    return this.quantums.map((q) => {
      if (!frustum.intersectsBox(q.box3)) return false;
      const r = q.ref;
      const pts = [[(r.min[0] + r.max[0]) / 2, (r.min[1] + r.max[1]) / 2, (r.min[2] + r.max[2]) / 2]];
      for (const x of [r.min[0] + 0.05, r.max[0] - 0.05]) {
        for (const y of [r.min[1] + 0.05, r.max[1] - 0.05]) {
          for (const z of [r.min[2] + 0.05, r.max[2] - 0.05]) pts.push([x, y, z]);
        }
      }
      return pts.some((p) => frustum.containsPoint(new THREE.Vector3(...p)) && this.sim.lineOfSight(eye, p, r));
    });
  }

  sync(time, dt, target) {
    const sim = this.sim;
    // panneaux : celui qu'on vise brille
    for (const p of this.panels) {
      const aimed = target && target.kind === 'panneau' && sim.panels.indexOf(target.ref) === this.panels.indexOf(p);
      p.mat.color.copy(p.base).multiplyScalar(aimed ? 1.25 : 0.95 + Math.sin(time * 2) * 0.05);
    }
    for (const p of this.plates) p.glowMat.color.setHex(p.ref.pressed ? 0xfff6c8 : p.base);
    // portes : se rétractent dans leur sens d'ouverture
    for (const d of this.doors) {
      const r = d.ref;
      const s = parseSens(r.sens);
      const size = [0, 1, 2].map((i) => r.max[i] - r.min[i]);
      const k = Math.max(0.02, 1 - r.open);
      const scale = [1, 1, 1];
      scale[s.axis] = k;
      const c = [0, 1, 2].map((i) => (r.min[i] + r.max[i]) / 2);
      c[s.axis] = s.sign > 0 ? r.max[s.axis] - (size[s.axis] * k) / 2 : r.min[s.axis] + (size[s.axis] * k) / 2;
      d.mesh.scale.set(...scale);
      d.mesh.position.set(...c);
      d.mesh.visible = r.open < 0.98;
    }
    for (const q of this.quantums) {
      const target = q.ref.solid ? 1 : 0.1;
      q.mat.opacity += (target - q.mat.opacity) * Math.min(1, dt * 10);
      q.mat.depthWrite = q.mat.opacity > 0.9;
      q.lines.material.opacity = q.ref.solid ? 0.9 : 0.5;
    }
    for (const c of this.cubes) {
      const r = c.ref;
      c.group.position.set(...r.body.c);
      c.group.scale.setScalar(r.body.h[0] / 0.4);
      const key = gravityKey(r.g);
      if (key !== c.key) {
        c.key = key;
        if (c.band) {
          paint(c.mesh.geometry, 0xf4f1fa);
          c.band.material.color.setHex(GRAV_COLORS[key]);
          // la bande est perpendiculaire à la gravité du cube
          c.band.scale.set(1, 1, 1);
          c.band.rotation.set(0, 0, 0);
          if (r.g.axis === 0) c.band.rotation.z = Math.PI / 2;
          if (r.g.axis === 2) c.band.rotation.x = Math.PI / 2;
        } else {
          paint(c.mesh.geometry, GRAV_COLORS[key]);
        }
        c.mesh.geometry.attributes.color.needsUpdate = true;
      }
      const aimed = target && target.kind === 'cube' && target.ref === r;
      c.mesh.material.color.setScalar(aimed || r.carried ? 1.18 : 1);
    }
    for (const il of this.illusions) {
      const r = il.ref;
      // une fois alignés, les fragments glissent vers leur vraie place ; avant, ils restent figés
      const e = 1 - (1 - r.t) ** 3;
      for (const fr of il.frags) {
        const f = fr.f;
        if (!r.done) {
          fr.mesh.position.set(...f.scatter);
          fr.mesh.scale.setScalar(f.k);
        } else {
          fr.mesh.position.set(...f.scatter.map((v, a) => v + (f.center[a] - v) * e));
          fr.mesh.scale.setScalar(f.k + (1 - f.k) * e);
        }
      }
      // l'anneau pulse, s'embrase près du point de vue, et s'éteint une fois l'illusion réelle
      const pulse = 0.55 + Math.sin(time * 3) * 0.2;
      il.ringMat.opacity = r.done ? Math.max(0.12, 0.6 * (1 - r.t)) : r.near ? 0.95 : pulse;
      il.ring.scale.setScalar(r.near && !r.done ? 1 + Math.sin(time * 8) * 0.05 : 1);
    }
    if (this.orb) {
      const st = sim.recorder.state;
      this.orbMat.color.setHex(st === 'rec' ? (Math.sin(time * 10) > 0 ? 0xff5a6e : 0x8a2a3a) : st === 'idle' ? 0x8fe3ff : 0x7fe9ff);
      this.orb.position.y = sim.recorder.max[1] + 0.35 + Math.sin(time * 2) * 0.06;
      this.orb.rotation.y = time;
    }
    if (sim.ghost) {
      this.ghost.visible = true;
      this.ghost.position.set(...sim.ghost.c);
      const axis = sim.ghost.h.indexOf(Math.max(...sim.ghost.h));
      this.ghost.rotation.set(axis === 2 ? Math.PI / 2 : 0, 0, axis === 0 ? Math.PI / 2 : 0);
      this.ghostMat.opacity = 0.3 + Math.sin(time * 3) * 0.08;
    } else {
      this.ghost.visible = false;
    }
    if (this.exitPoints) {
      this.exitMat.opacity = 0.28 + Math.sin(time * 2.5) * 0.1;
      const ep = this.exitParticles;
      for (let i = 0; i < ep.n; i++) {
        ep.pos[i * 3 + 1] += ep.speed[i] * dt;
        if (ep.pos[i * 3 + 1] > ep.max[1]) ep.pos[i * 3 + 1] = ep.min[1];
      }
      this.exitPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.map !== panelTex && o.material.map !== stripeTex) o.material.dispose?.();
    });
  }
}

function parseSens(s) {
  return { axis: 'xyz'.indexOf(s[1]), sign: s[0] === '-' ? -1 : 1 };
}

export { tmpBox, bodyBox };
