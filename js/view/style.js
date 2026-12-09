import * as THREE from 'three';

// Direction artistique : couleurs plates selon l'orientation des faces, contours fins,
// brume pastel. Pas d'éclairage : la "lumière" est peinte dans les couleurs.

// Couleur associée à chaque direction de gravité (cubes, panneaux, indicateur)
export const GRAV_COLORS = {
  '-y': 0xff8a7a,
  '+y': 0x6fe0c0,
  '-x': 0xa98bff,
  '+x': 0xffc35e,
  '-z': 0x6bc0ff,
  '+z': 0xff8fd0,
};

export const GRAV_NAMES = {
  '-y': 'BAS',
  '+y': 'HAUT',
  '-x': 'OUEST',
  '+x': 'EST',
  '-z': 'NORD',
  '+z': 'SUD',
};

// Multiplicateurs d'ombrage par face pour les objets d'une seule couleur
const SHADE = { py: 1.0, pz: 0.88, px: 0.8, nz: 0.74, nx: 0.68, ny: 0.55 };

function faceKey(nx, ny, nz) {
  if (ny > 0.5) return 'py';
  if (ny < -0.5) return 'ny';
  if (nx > 0.5) return 'px';
  if (nx < -0.5) return 'nx';
  if (nz > 0.5) return 'pz';
  return 'nz';
}

// Colorie une géométrie : `faces` = { py, ny, px, nx, pz, nz } (hex) ou une couleur unique
export function paint(geo, faces, tint = 1) {
  const n = geo.attributes.normal;
  const colors = new Float32Array(n.count * 3);
  const single = typeof faces === 'number' ? new THREE.Color(faces) : null;
  const cache = {};
  const c = new THREE.Color();
  for (let i = 0; i < n.count; i++) {
    const k = faceKey(n.getX(i), n.getY(i), n.getZ(i));
    if (single) {
      c.copy(single).multiplyScalar(SHADE[k] * tint);
    } else {
      cache[k] ||= new THREE.Color(faces[k]);
      c.copy(cache[k]).multiplyScalar(tint);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function boxGeo(min, max) {
  const g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  g.translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
  return g;
}

export const flatMaterial = () => new THREE.MeshBasicMaterial({ vertexColors: true });

export function lineMaterial(color, opacity = 0.55) {
  return new THREE.LineBasicMaterial({ color, transparent: true, opacity });
}

// Ciel : dégradé équirectangulaire (haut, horizon, bas) avec un halo de soleil
export function skyTexture([top, horizon, bottom]) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const hex = (h) => `#${h.toString(16).padStart(6, '0')}`;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, hex(top));
  g.addColorStop(0.42, hex(horizon));
  g.addColorStop(0.5, hex(horizon));
  g.addColorStop(0.62, hex(horizon));
  g.addColorStop(1, hex(bottom));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  // halo lumineux
  const sun = ctx.createRadialGradient(620, 230, 0, 620, 230, 260);
  sun.addColorStop(0, 'rgba(255,255,250,0.85)');
  sun.addColorStop(0.35, 'rgba(255,250,240,0.35)');
  sun.addColorStop(1, 'rgba(255,250,240,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Motif des panneaux de gravité : cibles concentriques
export function panelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  for (let i = 0; i < 4; i++) {
    ctx.lineWidth = 5;
    ctx.strokeRect(10 + i * 14, 10 + i * 14, 108 - i * 28, 108 - i * 28);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = -64; x < 128; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 8, 64);
    ctx.lineTo(x + 72, 0);
    ctx.lineTo(x + 64, 0);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
