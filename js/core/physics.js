// Physique minimale, sans dépendance à Three.js (testable dans Node).
// Le monde est fait de boîtes alignées sur les axes (AABB).
// La gravité pointe toujours le long d'un axe : { axis: 0|1|2, sign: -1|+1 } = direction du "bas".

export const AXES = { x: 0, y: 1, z: 2 };
const EPS = 1e-4;

export function parseGravity(s) {
  return { axis: AXES[s[1]], sign: s[0] === '-' ? -1 : 1 };
}

export function gravityKey(g) {
  return `${g.sign < 0 ? '-' : '+'}${'xyz'[g.axis]}`;
}

export function gravityVector(g) {
  const v = [0, 0, 0];
  v[g.axis] = g.sign;
  return v;
}

export function sameGravity(a, b) {
  return a.axis === b.axis && a.sign === b.sign;
}

// [x1,y1,z1,x2,y2,z2] dans n'importe quel ordre -> { min, max }
export function box(arr) {
  return {
    min: [Math.min(arr[0], arr[3]), Math.min(arr[1], arr[4]), Math.min(arr[2], arr[5])],
    max: [Math.max(arr[0], arr[3]), Math.max(arr[1], arr[4]), Math.max(arr[2], arr[5])],
  };
}

export function overlap(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a.max[i] <= b.min[i] + 1e-6 || a.min[i] >= b.max[i] - 1e-6) return false;
  }
  return true;
}

export function center(b) {
  return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
}

// Corps mobile : centre c, demi-tailles h
export function bodyBox(body) {
  return {
    min: [body.c[0] - body.h[0], body.c[1] - body.h[1], body.c[2] - body.h[2]],
    max: [body.c[0] + body.h[0], body.c[1] + body.h[1], body.c[2] + body.h[2]],
  };
}

// Demi-tailles d'un personnage (1,7 m de haut, 0,6 m de large) selon la gravité
export function humanHalf(g) {
  const h = [0.3, 0.3, 0.3];
  h[g.axis] = 0.85;
  return h;
}

// Déplacement axe par axe avec collisions. `step` = hauteur de marche franchissable.
export function moveBody(body, delta, solids, g, step = 0) {
  const res = { grounded: false, hit: [false, false, false] };
  const up = g.axis;
  const upSign = -g.sign;
  for (let ax = 0; ax < 3; ax++) {
    const d = delta[ax];
    if (d === 0) continue;
    body.c[ax] += d;
    for (const s of solids) {
      let b = bodyBox(body);
      if (!overlap(b, s)) continue;
      // monter une petite marche
      if (step > 0 && ax !== up) {
        const feet = upSign > 0 ? b.min[up] : b.max[up];
        const top = upSign > 0 ? s.max[up] : s.min[up];
        const rise = (top - feet) * upSign;
        if (rise > 0 && rise <= step) {
          const saved = body.c[up];
          body.c[up] += (rise + 0.002) * upSign;
          b = bodyBox(body);
          if (!solids.some((o) => overlap(b, o))) continue;
          body.c[up] = saved;
        }
      }
      if (d > 0) body.c[ax] = s.min[ax] - body.h[ax] - EPS;
      else body.c[ax] = s.max[ax] + body.h[ax] + EPS;
      res.hit[ax] = true;
      if (ax === g.axis && Math.sign(d) === g.sign) res.grounded = true;
    }
  }
  return res;
}

// Sort un corps des boîtes dans lesquelles il est coincé (après un changement de gravité)
export function depenetrate(body, solids) {
  for (let iter = 0; iter < 8; iter++) {
    let moved = false;
    for (const s of solids) {
      const b = bodyBox(body);
      if (!overlap(b, s)) continue;
      let best = null;
      for (let ax = 0; ax < 3; ax++) {
        const pushPos = s.max[ax] - b.min[ax] + EPS;
        const pushNeg = b.max[ax] - s.min[ax] + EPS;
        if (!best || pushPos < best.d) best = { ax, d: pushPos, sign: 1 };
        if (pushNeg < best.d) best = { ax, d: pushNeg, sign: -1 };
      }
      body.c[best.ax] += best.d * best.sign;
      moved = true;
    }
    if (!moved) return true;
  }
  return false;
}

// Rayon contre boîte (méthode des dalles). Renvoie { t, normal } ou null.
export function rayBox(o, d, b) {
  let tmin = -Infinity;
  let tmax = Infinity;
  let nAxis = -1;
  let nSign = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < b.min[i] || o[i] > b.max[i]) return null;
      continue;
    }
    let t1 = (b.min[i] - o[i]) / d[i];
    let t2 = (b.max[i] - o[i]) / d[i];
    let s1 = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      s1 = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nAxis = i;
      nSign = s1;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmax < 0 || tmin < 0 || nAxis < 0) return null;
  const normal = [0, 0, 0];
  normal[nAxis] = nSign;
  return { t: tmin, normal, axis: nAxis };
}

// Rotation autour de Y (radians), appliquée à [x, y, z]
export function rotY(v, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}
