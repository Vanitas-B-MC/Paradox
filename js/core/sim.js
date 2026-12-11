import {
  parseGravity, gravityKey, sameGravity, box, overlap, bodyBox, humanHalf, moveBody, depenetrate, rayBox, rotY, center,
} from './physics.js';

// Réglages physiques
export const PHYS = {
  gravity: 22,
  jump: 7.4,
  speed: 4.3,
  airControl: 0.35,
  terminal: 40,
  reach: 3.6, // portée pour prendre un cube
  attractRange: 16, // portée des panneaux de gravité
  carryDist: 2.1,
  step: 0.32,
  cubeHalf: 0.4,
  perspMax: 60, // distance max de pose d'un objet à l'échelle
  echelleMin: 0.2, // demi-taille mini d'un cube à l'échelle
  echelleMax: 2.6, // demi-taille maxi
  eyeHeight: 1.55, // hauteur des yeux au-dessus des pieds
};

const PORTAL_W = 2;
const PORTAL_H = 3;

// Simulation d'une pièce : logique pure, sans rendu (testable dans Node)
export class Sim {
  constructor(def) {
    this.def = def;
    this.events = [];
    this.time = 0;

    this.statics = (def.blocs || []).map((b) => ({ ...box(b), kind: 'bloc' }));
    this.panels = (def.panneaux || []).map((b) => ({ ...box(b), kind: 'panneau' }));
    this.plates = (def.plaques || []).map((p) => {
      const b = box(p.box);
      const n = parseGravity(p.normale || '+y');
      const sensor = { min: [...b.min], max: [...b.max] };
      if (n.sign > 0) sensor.max[n.axis] += 0.4;
      else sensor.min[n.axis] -= 0.4;
      return { id: p.id, ...b, normal: n, sensor, pressed: false, lourde: p.lourde || 0, legere: p.legere || 0 };
    });
    this.doors = (def.portes || []).map((d) => ({
      ...box(d.box), requiert: d.requiert, open: 0, target: 0, sens: d.sens || '+y',
    }));
    this.quantums = (def.quantiques || []).map((q) => ({
      ...box(q.box), mode: q.mode, observed: false, solid: q.mode === 'pasvu', linger: 0,
    }));
    this.cubes = (def.cubes || []).map((c, i) => {
      const half = c.demi ?? PHYS.cubeHalf;
      return {
        id: i,
        spawn: [...c.pos],
        spawnG: parseGravity(c.gravite || '-y'),
        spawnHalf: half,
        mode: c.mode || 'fixe',
        // « échelle » : sa taille suit la distance à laquelle on le tient (perspective forcée)
        echelle: !!c.echelle,
        hmin: c.min ?? PHYS.echelleMin,
        hmax: c.max ?? PHYS.echelleMax,
        pickRatio: half / PHYS.carryDist,
        body: { c: [...c.pos], h: [half, half, half] },
        g: parseGravity(c.gravite || '-y'),
        v: [0, 0, 0],
        carried: false,
      };
    });
    this.recorder = def.enregistreur
      ? {
        ...box([def.enregistreur.pos[0] - 0.4, def.enregistreur.pos[1], def.enregistreur.pos[2] - 0.4,
          def.enregistreur.pos[0] + 0.4, def.enregistreur.pos[1] + 1, def.enregistreur.pos[2] + 0.4]),
        duree: def.enregistreur.duree || 10,
        state: 'idle',
        frames: [],
        t: 0,
        acc: 0,
      }
      : null;
    this.ghost = null; // { c, h }
    this.portals = [];
    for (const pair of def.portails || []) {
      const a = makePortal(pair.a);
      const b = makePortal(pair.b);
      a.partner = b;
      b.partner = a;
      this.portals.push(a, b);
    }
    // montants et linteau de chaque portail (solides)
    this.frames = [];
    for (const pt of this.portals) {
      const [x, y, z] = pt.pos;
      const r = pt.r;
      for (const side of [-1, 1]) {
        const cx = x + r[0] * side * (PORTAL_W / 2 + 0.15);
        const cz = z + r[2] * side * (PORTAL_W / 2 + 0.15);
        const hx = Math.abs(r[0]) > 0.5 ? 0.15 : 0.15;
        this.frames.push({ min: [cx - hx, y, cz - hx], max: [cx + hx, y + PORTAL_H + 0.3, cz + hx], kind: 'cadre' });
      }
      const ax = Math.abs(r[0]) > 0.5;
      const half = PORTAL_W / 2 + 0.3;
      this.frames.push({
        min: [x - (ax ? half : 0.15), y + PORTAL_H, z - (ax ? 0.15 : half)],
        max: [x + (ax ? half : 0.15), y + PORTAL_H + 0.3, z + (ax ? 0.15 : half)],
        kind: 'cadre',
      });
    }
    // Illusions : des fragments éparpillés qui, vus depuis le bon point et dans la bonne direction,
    // s'alignent et deviennent un objet réel (perspective forcée). Une fois formé, il reste.
    this.illusions = (def.illusions || []).map((il) => {
      const point = il.point || [il.repere[0], il.repere[1] + PHYS.eyeHeight, il.repere[2]];
      const boxes = il.boites.map((b) => ({ ...box(b), kind: 'illusion' }));
      const frags = boxes.map((b, i) => {
        const c = center(b);
        const k = il.echelles?.[i] ?? 0.55 + (((i * 37 + 11) % 100) / 100) * 0.95;
        // même direction vue depuis `point`, autre distance, taille proportionnelle : l'image est identique
        const scatter = [0, 1, 2].map((a) => point[a] + (c[a] - point[a]) * k);
        return { center: c, k, scatter };
      });
      return {
        point,
        repere: il.repere || [point[0], point[1] - PHYS.eyeHeight, point[2]],
        rayon: il.rayon ?? 0.7,
        cible: il.cible || center(box(il.boites[Math.floor(il.boites.length / 2)])),
        cos: Math.cos(((il.angle ?? 14) * Math.PI) / 180),
        boxes,
        frags,
        done: false,
        near: false,
        t: 0,
      };
    });
    this.exit = def.sortie ? box(def.sortie) : null;

    const g = parseGravity(def.gravite || '-y');
    this.player = {
      g,
      body: { c: [0, 0, 0], h: humanHalf(g) },
      v: [0, 0, 0],
      grounded: false,
      carrying: null,
    };
    this.spawnPlayer();
    this.done = false;
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  spawnPlayer() {
    const p = this.player;
    const g = parseGravity(this.def.gravite || '-y');
    p.g = g;
    p.body.h = humanHalf(g);
    const feet = this.def.depart.pos;
    p.body.c = [...feet];
    p.body.c[g.axis] -= g.sign * (p.body.h[g.axis] + 0.01);
    p.v = [0, 0, 0];
    if (p.carrying) p.carrying.carried = false;
    p.carrying = null;
    for (const portal of this.portals) portal.prev = this.portalSide(portal, p.body.c);
  }

  respawnCube(cube) {
    cube.body.c = [...cube.spawn];
    cube.body.h = [cube.spawnHalf, cube.spawnHalf, cube.spawnHalf];
    cube.pickRatio = cube.spawnHalf / PHYS.carryDist;
    cube.g = { ...cube.spawnG };
    cube.v = [0, 0, 0];
    if (cube.carried) {
      cube.carried = false;
      this.player.carrying = null;
    }
  }

  // ------------------------------------------------------------ Solides
  solidDoors() {
    return this.doors.filter((d) => d.open < 0.9);
  }

  solidQuantums() {
    return this.quantums.filter((q) => q.solid);
  }

  pedestal() {
    return this.recorder ? [this.recorder] : [];
  }

  illusionSolids() {
    return this.illusions.filter((il) => il.done).flatMap((il) => il.boxes);
  }

  worldSolids() {
    return [...this.statics, ...this.panels, ...this.plates, ...this.frames, ...this.solidDoors(), ...this.solidQuantums(), ...this.pedestal(), ...this.illusionSolids()];
  }

  playerSolids() {
    return [...this.worldSolids(), ...this.cubes.filter((c) => !c.carried).map((c) => bodyBox(c.body))];
  }

  // ------------------------------------------------------------ Regard
  // Premier objet touché par un rayon (pour viser cubes, panneaux, enregistreur)
  raycast(o, d, maxT = 50, ignoreCarried = true) {
    let best = null;
    const test = (b, kind, ref) => {
      const hit = rayBox(o, d, b);
      if (hit && hit.t <= maxT && (!best || hit.t < best.t - 1e-4 || (Math.abs(hit.t - best.t) <= 1e-4 && kind === 'panneau'))) {
        best = { ...hit, kind, ref };
      }
    };
    for (const s of this.statics) test(s, 'bloc', s);
    for (const s of this.illusionSolids()) test(s, 'bloc', s);
    for (const s of this.plates) test(s, 'bloc', s);
    for (const s of this.frames) test(s, 'bloc', s);
    for (const s of this.panels) test(s, 'panneau', s);
    for (const s of this.solidDoors()) test(s, 'porte', s);
    for (const s of this.solidQuantums()) test(s, 'quantique', s);
    if (this.recorder) test(this.recorder, 'enregistreur', this.recorder);
    for (const c of this.cubes) {
      if (ignoreCarried && c.carried) continue;
      test(bodyBox(c.body), 'cube', c);
    }
    return best;
  }

  // Ligne de vue dégagée entre deux points (pour l'observation des blocs quantiques)
  lineOfSight(from, to, ignore) {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const len = Math.hypot(...d);
    const dir = d.map((x) => x / len);
    for (const s of [...this.statics, ...this.panels, ...this.frames, ...this.solidDoors(), ...this.illusionSolids()]) {
      const hit = rayBox(from, dir, s);
      if (hit && hit.t < len - 0.05) return false;
    }
    for (const q of this.quantums) {
      if (q === ignore || !q.solid) continue;
      const hit = rayBox(from, dir, q);
      if (hit && hit.t < len - 0.05) return false;
    }
    return true;
  }

  eye() {
    const p = this.player;
    const e = [...p.body.c];
    e[p.g.axis] -= p.g.sign * 0.7;
    return e;
  }

  // ------------------------------------------------------------ Actions
  setGravity(g) {
    const p = this.player;
    if (sameGravity(g, p.g)) return false;
    p.g = g;
    p.body.h = humanHalf(g);
    p.v = [0, 0, 0];
    p.grounded = false;
    depenetrate(p.body, this.playerSolids());
    this.emit('gravity', { g: gravityKey(g) });
    return true;
  }

  attract(ray) {
    const hit = this.raycast(ray.o, ray.d, PHYS.attractRange);
    if (!hit || hit.kind !== 'panneau') return false;
    // la surface visée devient le sol : la gravité pointe vers elle
    const g = { axis: hit.axis, sign: -hit.normal[hit.axis] };
    return this.setGravity(g);
  }

  interact(ray) {
    const p = this.player;
    if (p.carrying) {
      this.drop();
      return;
    }
    const hit = this.raycast(ray.o, ray.d, PHYS.reach);
    if (!hit) return;
    if (hit.kind === 'cube') {
      const c = hit.ref;
      p.carrying = c;
      c.carried = true;
      c.v = [0, 0, 0];
      if (c.echelle) {
        // la taille apparente est conservée : taille / distance reste constante tant qu'on le tient
        const dist = Math.hypot(c.body.c[0] - ray.o[0], c.body.c[1] - ray.o[1], c.body.c[2] - ray.o[2]);
        c.pickRatio = c.body.h[0] / Math.max(0.3, dist);
      }
      this.emit('pick', { echelle: c.echelle });
    } else if (hit.kind === 'enregistreur') {
      this.startRecording();
    }
  }

  drop() {
    const p = this.player;
    const c = p.carrying;
    if (!c) return;
    c.carried = false;
    if (c.mode === 'suiveur') c.g = { ...p.g };
    c.v = [0, 0, 0];
    depenetrate(c.body, [...this.worldSolids(), bodyBox(p.body)]);
    p.carrying = null;
    this.emit('drop', { g: gravityKey(c.g) });
  }

  startRecording() {
    const r = this.recorder;
    r.state = 'rec';
    r.frames = [];
    r.t = 0;
    r.acc = 0;
    this.ghost = null;
    this.emit('recStart');
  }

  // ------------------------------------------------------------ Mise à jour
  // input = { wish:[x,y,z], jump, interact, attract, ray:{o,d}, carryTarget:[x,y,z] }
  update(dt, input) {
    this.events = [];
    this.time += dt;
    const p = this.player;
    if (input.attract) this.attract(input.ray);
    if (input.interact) this.interact(input.ray);

    this.updateQuantums(dt);
    this.updatePlayer(dt, input);
    this.updateCarried(input.carryTarget, input.ray);
    this.updateCubes(dt);
    this.updateRecorder(dt);
    this.updatePlates();
    this.updateDoors(dt);
    this.updatePortals();
    this.updateIllusions(dt, input.ray);

    if (this.exit && overlap(bodyBox(p.body), this.exit) && !this.done) {
      this.done = true;
      this.emit('exit');
    }
    // chute dans le vide
    const cen = this.def.centre || [0, 0, 0];
    const lim = this.def.limite || 70;
    const far = (c) => Math.hypot(c[0] - cen[0], c[1] - cen[1], c[2] - cen[2]) > lim;
    if (far(p.body.c)) {
      this.spawnPlayer();
      this.emit('respawn');
    }
    for (const c of this.cubes) if (!c.carried && far(c.body.c)) this.respawnCube(c);
    return this.events;
  }

  updatePlayer(dt, input) {
    const p = this.player;
    const g = p.g;
    const control = p.grounded ? 1 : PHYS.airControl;
    const k = 1 - Math.exp(-dt * 12 * control);
    for (let ax = 0; ax < 3; ax++) {
      if (ax === g.axis) continue;
      const target = (input.wish?.[ax] || 0) * PHYS.speed;
      p.v[ax] += (target - p.v[ax]) * k;
    }
    p.v[g.axis] += g.sign * PHYS.gravity * dt;
    if (Math.abs(p.v[g.axis]) > PHYS.terminal) p.v[g.axis] = Math.sign(p.v[g.axis]) * PHYS.terminal;
    if (input.jump && p.grounded) {
      p.v[g.axis] = -g.sign * PHYS.jump;
      this.emit('jump');
    }
    const wasGrounded = p.grounded;
    const fallSpeed = Math.abs(p.v[g.axis]);
    const res = moveBody(p.body, p.v.map((v) => v * dt), this.playerSolids(), g, wasGrounded ? PHYS.step : 0);
    for (let ax = 0; ax < 3; ax++) if (res.hit[ax]) p.v[ax] = 0;
    p.grounded = res.grounded;
    if (p.grounded && !wasGrounded && fallSpeed > 4) this.emit('land', { force: fallSpeed });
  }

  // Cube « à l'échelle » : posé au point visé, sa taille est proportionnelle à sa distance
  // (il paraît toujours de la même taille à l'écran, comme dans Superliminal).
  placeScaled(c, ray) {
    const hit = this.raycast(ray.o, ray.d, PHYS.perspMax);
    const t = hit ? hit.t : PHYS.perspMax;
    const r = c.pickRatio;
    let d = Math.max(0.1, (t - 0.05) / (1 + r));
    let half = r * d;
    if (half > c.hmax) {
      half = c.hmax;
      d = Math.max(0.1, t - 0.05 - half);
    } else if (half < c.hmin) {
      half = c.hmin;
      d = Math.max(half + 0.3, t - 0.05 - half);
    }
    c.body.h = [half, half, half];
    c.body.c = [ray.o[0] + ray.d[0] * d, ray.o[1] + ray.d[1] * d, ray.o[2] + ray.d[2] * d];
    depenetrate(c.body, this.worldSolids());
  }

  updateCarried(target, ray) {
    const p = this.player;
    const c = p.carrying;
    if (c && c.echelle && ray) {
      this.placeScaled(c, ray);
      return;
    }
    if (!c || !target) return;
    const delta = [target[0] - c.body.c[0], target[1] - c.body.c[1], target[2] - c.body.c[2]];
    const len = Math.hypot(...delta);
    const maxStep = 1.0;
    if (len > maxStep) for (let i = 0; i < 3; i++) delta[i] *= maxStep / len;
    moveBody(c.body, delta, this.worldSolids(), c.g, 0);
    const dist = Math.hypot(target[0] - c.body.c[0], target[1] - c.body.c[1], target[2] - c.body.c[2]);
    if (dist > 2.6) this.drop();
  }

  updateCubes(dt) {
    const p = this.player;
    for (const c of this.cubes) {
      if (c.carried) continue;
      const g = c.g;
      c.v[g.axis] += g.sign * PHYS.gravity * dt;
      if (Math.abs(c.v[g.axis]) > PHYS.terminal) c.v[g.axis] = Math.sign(c.v[g.axis]) * PHYS.terminal;
      for (let ax = 0; ax < 3; ax++) if (ax !== g.axis) c.v[ax] *= Math.exp(-dt * 6);
      const others = this.cubes.filter((o) => o !== c && !o.carried).map((o) => bodyBox(o.body));
      const solids = [...this.worldSolids(), ...others, bodyBox(p.body)];
      const res = moveBody(c.body, c.v.map((v) => v * dt), solids, g, 0);
      for (let ax = 0; ax < 3; ax++) if (res.hit[ax]) c.v[ax] = 0;
    }
  }

  setObserved(index, value) {
    if (this.quantums[index]) this.quantums[index].observed = value;
  }

  updateQuantums(dt) {
    const bodies = [bodyBox(this.player.body), ...this.cubes.map((c) => bodyBox(c.body))];
    if (this.ghost) bodies.push(bodyBox(this.ghost));
    for (const q of this.quantums) {
      const want = q.mode === 'vu' ? q.observed : !q.observed;
      if (want) {
        q.linger = 0.35;
        // ne se solidifie jamais sur quelqu'un
        if (!q.solid && !bodies.some((b) => overlap(b, q))) q.solid = true;
      } else if (q.solid) {
        q.linger -= dt;
        if (q.linger <= 0) q.solid = false;
      }
    }
  }

  updateRecorder(dt) {
    const r = this.recorder;
    if (!r) return;
    const p = this.player;
    if (r.state === 'rec') {
      r.t += dt;
      r.acc += dt;
      while (r.acc >= 1 / 30) {
        r.acc -= 1 / 30;
        r.frames.push({ c: [...p.body.c], h: [...p.body.h] });
      }
      if (r.t >= r.duree) {
        r.state = 'replay';
        r.t = 0;
        this.emit('recEnd');
      }
    } else if (r.state === 'replay' || r.state === 'done') {
      r.t += dt;
      const i = Math.min(r.frames.length - 1, Math.floor(r.t * 30));
      if (i >= 0) {
        const f = r.frames[i];
        this.ghost = { c: [...f.c], h: [...f.h] };
      }
      if (r.state === 'replay' && i >= r.frames.length - 1) r.state = 'done';
    }
  }

  updatePlates() {
    const items = [{ b: bodyBox(this.player.body), who: 'joueur', half: 0 }];
    for (const c of this.cubes) if (!c.carried) items.push({ b: bodyBox(c.body), who: 'cube', half: c.body.h[0] });
    if (this.ghost) items.push({ b: bodyBox(this.ghost), who: 'echo', half: 0 });
    for (const pl of this.plates) {
      // une plaque « lourde » ne réagit qu'à un cube assez grand, une plaque « légère » qu'à un cube assez petit
      const now = items.some((it) => overlap(it.b, pl.sensor)
        && (!pl.lourde || (it.who === 'cube' && it.half >= pl.lourde))
        && (!pl.legere || (it.who === 'cube' && it.half <= pl.legere)));
      if (now !== pl.pressed) this.emit(now ? 'plateOn' : 'plateOff', { id: pl.id });
      pl.pressed = now;
    }
  }

  // Aligne-t-on les fragments ? Il faut être au bon endroit ET regarder vers la cible.
  updateIllusions(dt, ray) {
    const e = this.eye();
    for (const il of this.illusions) {
      if (il.done) {
        il.t = Math.min(1, il.t + dt / 0.9);
        continue;
      }
      const off = Math.hypot(e[0] - il.point[0], e[1] - il.point[1], e[2] - il.point[2]);
      il.near = off <= il.rayon * 2;
      if (off > il.rayon || !ray) continue;
      const to = [il.cible[0] - e[0], il.cible[1] - e[1], il.cible[2] - e[2]];
      const len = Math.hypot(...to) || 1;
      const dot = (to[0] * ray.d[0] + to[1] * ray.d[1] + to[2] * ray.d[2]) / len;
      if (dot >= il.cos) {
        il.done = true;
        il.t = 0;
        this.emit('illusion');
      }
    }
  }

  plate(id) {
    return this.plates.find((p) => p.id === id);
  }

  updateDoors(dt) {
    const bodies = [bodyBox(this.player.body), ...this.cubes.map((c) => bodyBox(c.body))];
    for (const d of this.doors) {
      const ok = d.requiert.every((id) => this.plate(id)?.pressed);
      const before = d.target;
      if (ok) d.target = 1;
      else if (!bodies.some((b) => overlap(b, d))) d.target = 0;
      if (d.target !== before) this.emit(d.target ? 'doorOpen' : 'doorClose');
      d.open += Math.sign(d.target - d.open) * Math.min(Math.abs(d.target - d.open), dt * 2.2);
    }
  }

  // ------------------------------------------------------------ Portails
  portalSide(portal, c) {
    const rel = [c[0] - portal.pos[0], c[1] - portal.pos[1], c[2] - portal.pos[2]];
    return rel[0] * portal.n[0] + rel[2] * portal.n[2];
  }

  updatePortals() {
    const p = this.player;
    for (const portal of this.portals) {
      const c = p.body.c;
      const side = this.portalSide(portal, c);
      const rel = [c[0] - portal.pos[0], c[1] - portal.pos[1], c[2] - portal.pos[2]];
      const lateral = rel[0] * portal.r[0] + rel[2] * portal.r[2];
      const inFrame = Math.abs(lateral) < PORTAL_W / 2 && rel[1] > -0.5 && rel[1] < PORTAL_H;
      if (portal.prev > 0 && side <= 0 && inFrame) {
        this.teleport(portal);
        return;
      }
      portal.prev = side;
    }
  }

  teleport(from) {
    const to = from.partner;
    const theta = to.yaw - from.yaw + Math.PI;
    const p = this.player;
    const map = (c) => {
      const rel = rotY([c[0] - from.pos[0], c[1] - from.pos[1], c[2] - from.pos[2]], theta);
      return [to.pos[0] + rel[0], to.pos[1] + rel[1], to.pos[2] + rel[2]];
    };
    p.body.c = map(p.body.c);
    p.v = rotY(p.v, theta);
    if (p.carrying) p.carrying.body.c = map(p.carrying.body.c);
    for (const portal of this.portals) portal.prev = this.portalSide(portal, p.body.c);
    this.emit('teleport', { theta });
  }
}

function makePortal(def) {
  const yaw = (def.yaw || 0) * Math.PI / 180;
  return {
    pos: [...def.pos],
    yaw,
    n: [Math.sin(yaw), 0, Math.cos(yaw)], // vers l'avant (côté d'où l'on entre)
    r: [Math.cos(yaw), 0, -Math.sin(yaw)],
    prev: 1,
    partner: null,
  };
}

export { center, bodyBox, gravityKey };
