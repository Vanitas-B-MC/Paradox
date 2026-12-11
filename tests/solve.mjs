// Résout automatiquement chaque dimension sur la vraie simulation : node tests/solve.mjs
import { Sim, PHYS } from '../js/core/sim.js';
import { ROOMS } from '../js/rooms.js';
import { gravityKey } from '../js/core/physics.js';

const DT = 1 / 60;
class Bot {
  constructor(def) { this.sim = new Sim(def); this.look = [0, 0, -1]; this.log = []; this.t = 0; this.events = []; this.obs = null; }
  get p() { return this.sim.player; }
  dir(to) { const e = this.sim.eye(); const d = [to[0] - e[0], to[1] - e[1], to[2] - e[2]]; const l = Math.hypot(...d); return d.map((x) => x / l); }
  step(input = {}) {
    if (this.obs) this.sim.quantums.forEach((q, i) => this.sim.setObserved(i, this.obs(q, i)));
    const e = this.sim.eye();
    const ray = { o: e, d: this.look };
    const carryTarget = [e[0] + this.look[0] * PHYS.carryDist, e[1] + this.look[1] * PHYS.carryDist, e[2] + this.look[2] * PHYS.carryDist];
    const ev = this.sim.update(DT, { ray, carryTarget, ...input });
    this.t += DT; this.events.push(...ev.map((x) => x.type));
    return ev;
  }
  wait(sec, input = {}) { for (let i = 0; i < sec * 60; i++) this.step(input); }
  lookAt(pt) { this.look = this.dir(pt); }
  // marcher vers un point (la composante de gravité est ignorée)
  walkTo(target, { tol = 0.25, timeout = 12, jumpWhenStuck = true, lookAt = null } = {}) {
    const g = this.p.g; let last = [...this.p.body.c]; let stuck = 0;
    for (let i = 0; i < timeout * 60; i++) {
      const c = this.p.body.c; const d = [0, 1, 2].map((a) => (a === g.axis ? 0 : target[a] - c[a]));
      const dist = Math.hypot(...d);
      if (dist < tol) return true;
      if (lookAt) this.lookAt(lookAt);
      else if (this.p.carrying && !this.fixedLook) { const e = this.sim.eye(); const tgt = [...target]; tgt[g.axis] = e[g.axis]; const dd = [tgt[0]-e[0], tgt[1]-e[1], tgt[2]-e[2]]; const l = Math.hypot(...dd); if (l > 0.3) this.look = dd.map((x) => x / l); }
      const wish = d.map((x) => x / dist);
      const moved = Math.hypot(c[0] - last[0], c[1] - last[1], c[2] - last[2]);
      stuck = moved < 0.01 ? stuck + 1 : 0; last = [...c];
      this.step({ wish, jump: jumpWhenStuck && stuck > 5 });
      if (this.sim.done) return true;
    }
    return false;
  }
  interact() { this.step({ interact: true }); }
  attract() { return this.step({ attract: true }); }
  pos() { return this.p.body.c.map((x) => x.toFixed(2)).join(', '); }
}

function check(name, cond, b) { if (!cond) { console.log(`   ✗ ${name}  (pos ${b.pos()}, g ${gravityKey(b.p.g)}, t=${b.t.toFixed(1)}s)`); return false; } console.log(`   ✓ ${name}`); return true; }
const results = [];
function run(idx, fn) {
  const def = ROOMS[idx]; const b = new Bot(def);
  console.log(`\n[${idx}] ${def.nom}`);
  try { fn(b); } catch (e) { console.log('   ERREUR', e.message); }
  const ok = b.sim.done; console.log(ok ? `   => RÉSOLUE en ${b.t.toFixed(1)} s simulées` : '   => NON RÉSOLUE'); results.push(ok);
  return b;
}

// 0 Vestibule
run(0, (b) => {
  b.wait(0.5);
  check('marche jusqu\'à la marche puis saute dessus', b.walkTo([0, 0, 4.5]) && b.p.body.c[1] > 1.5, b);
  b.walkTo([2.5, 0, 4.6]); b.lookAt([3, 1.41, 6]); b.interact();
  check('cube pris', !!b.p.carrying, b);
  b.walkTo([-3, 0, 4.5]); b.lookAt([-3, 1.5, 7]); b.wait(0.6); b.interact(); b.wait(1);
  check('plaque enfoncée', b.sim.plate('p1').pressed, b);
  b.wait(1); check('porte ouverte', b.sim.doors[0].open > 0.9, b);
  b.walkTo([0, 0, 9]); b.walkTo([0, 0, 16]);
});

// 1 Latérale
run(1, (b) => {
  b.wait(0.5); check('debout sur le mur (gravité -x)', b.p.grounded && b.p.body.c[0] < 1, b);
  b.walkTo([0, 1.5, 2.6]); b.lookAt([1.2, 0.41, 4]); b.interact(); check('cube pris', !!b.p.carrying, b);
  b.look = [1, 0, 0]; b.fixedLook = true;
  b.walkTo([0, 1.0, 10]); b.wait(0.5); b.interact(); b.wait(1.2);
  check('cube tombé sur la plaque (vers le sol du monde)', b.sim.plate('p1').pressed, b);
  b.wait(1); check('porte ouverte', b.sim.doors[0].open > 0.9, b);
  b.walkTo([0, 10, 12]); b.walkTo([0, 10, 19]);
});

// 2 Attraction
run(2, (b) => {
  b.wait(0.5);
  // depuis le sol, le panneau du plafond doit être caché
  let visible = 0;
  for (let x = -6.5; x <= 6.5; x += 0.5) for (let z = -6.5; z <= 6.5; z += 0.5) for (const [px, pz] of [[0, 0], [1.9, 1.9], [-1.9, 1.9], [1.9, -1.9], [-1.9, -1.9]]) {
    const o = [x, 1.55, z]; const t = [px, 9.9, pz]; const d = [t[0] - o[0], t[1] - o[1], t[2] - o[2]]; const l = Math.hypot(...d);
    const h = b.sim.raycast(o, d.map((v) => v / l), 30); if (h && h.kind === 'panneau' && h.ref.min[1] > 9) visible++;
  }
  check(`panneau du plafond invisible depuis le sol (${visible} lignes de vue)`, visible === 0, b);
  b.lookAt([6.95, 4, 0]); b.attract(); b.wait(1.5);
  check('attiré sur le mur est', gravityKey(b.p.g) === '+x' && b.p.grounded, b);
  b.walkTo([0, 8.6, 0]); b.lookAt([0, 9.9, 0]); b.attract(); b.wait(1.5);
  check('attiré au plafond', gravityKey(b.p.g) === '+y' && b.p.grounded, b);
  b.walkTo([0, 0, 0]);
});

// 3 Masse inversée
run(3, (b) => {
  b.wait(0.3);
  b.walkTo([3, 0, -3]);
  for (let i = 0; i < 60 && !b.p.carrying; i++) { b.lookAt(b.sim.cubes[1].body.c); b.step({ jump: i === 0, interact: i === 20 }); }
  check('cube suiveur attrapé au plafond en sautant', !!b.p.carrying, b);
  b.walkTo([-4, 0, 1.5]); b.lookAt([-4, 0.5, 4]); b.wait(0.5); b.interact(); b.wait(1);
  check('le cube suiveur adopte ma gravité et tombe sur p2', b.sim.plate('p2').pressed, b);
  b.walkTo([-4.5, 0, -1]); b.lookAt([-4.5, 1.39, -2.5]); b.interact(); check('cube inversé pris', !!b.p.carrying, b);
  b.walkTo([3, 0, 1]); b.lookAt([3, 2.5, 3]); b.wait(0.5); b.interact(); b.wait(1.2);
  check('cube inversé monte jusqu\'à p1 au plafond', b.sim.plate('p1').pressed, b);
  b.wait(0.8); check('porte ouverte', b.sim.doors[0].open > 0.9, b);
  b.walkTo([0, 0, 5]); b.walkTo([0, 0, 11]);
});

// 4 Quantique
run(4, (b) => {
  b.obs = () => false; b.wait(0.3);
  b.walkTo([0, 0, 3.5]); b.wait(0.5);
  b.walkTo([0, 0, 6], { timeout: 3 });
  for (let i = 0; i < 400 && !b.events.includes('respawn'); i++) b.step();
  check('sans regarder le pont, on tombe', b.events.includes('respawn'), b);
  b.events = [];
  b.obs = (q) => q.mode === 'vu'; b.wait(0.3);
  check('pont solide quand on le regarde', b.walkTo([0, 0, 17]) && !b.events.includes('respawn'), b);
  b.obs = () => false; // on ne regarde rien : le pont "pasvu" existe, le mur aussi
  check('second pont traversé en ne le regardant pas', b.walkTo([0, 0, 21]) && !b.events.includes('respawn'), b);
  b.walkTo([0, 0, 22.5], { jumpWhenStuck: false, timeout: 2 });
  check('le mur bloque quand on ne le regarde pas', b.p.body.c[2] < 22.8, b);
  b.obs = (q, i) => i === 7; b.wait(0.5);
  b.walkTo([0, 0, 26]);
});

// 5 Écho
run(5, (b) => {
  b.wait(0.3); b.lookAt([3, 0.5, -4]); b.interact();
  check('enregistrement lancé', b.sim.recorder.state === 'rec', b);
  b.walkTo([-4.5, 0, -4.5]); check('sur la plaque', b.sim.plate('p1').pressed, b);
  while (b.sim.recorder.state === 'rec') b.step();
  b.walkTo([0, 0, 5]); b.wait(3);
  check('l\'écho tient la plaque', b.sim.plate('p1').pressed && b.sim.doors[0].open > 0.9, b);
  b.walkTo([0, 0, 14]);
});

// 6 Retour
run(6, (b) => {
  b.wait(0.3); b.walkTo([0, 0, 7.5], { timeout: 4 });
  check('téléporté dans le Vestibule transformé', b.events.includes('teleport') && b.p.body.c[0] > 90, b);
  b.walkTo([100, 0, 4.5]); b.walkTo([103, 0, 4.8]); b.lookAt(b.sim.cubes[0].body.c); b.interact();
  check('cube au plafond attrapé', !!b.p.carrying, b);
  b.walkTo([97, 0, 4.6]); b.lookAt([97, 3.5, 7]); b.wait(0.5); b.interact(); b.wait(1.2);
  check('plaque du plafond enfoncée', b.sim.plate('q1').pressed, b);
  b.wait(1); b.events = [];
  b.walkTo([100, 0, 9.5]);
  for (let i = 0; i < 240 && !b.events.includes('teleport'); i++) b.step({ wish: [0, 0, 1] });
  check('ramené dans la salle de départ, de l\'autre côté du mur', b.events.includes('teleport') && b.p.body.c[2] < -5, b);
  b.walkTo([0, 0, -8]);
});

// 7 Convergence
run(7, (b) => {
  b.wait(0.3); b.lookAt([5, 0.5, -5]); b.interact();
  check('enregistrement lancé', b.sim.recorder.state === 'rec', b);
  b.lookAt([7.95, 2.5, -5]); b.attract(); b.wait(1);
  check('sur le mur est', gravityKey(b.p.g) === '+x' && b.p.grounded, b);
  b.walkTo([0, 5, 1]); check('sur la plaque murale', b.sim.plate('p1').pressed, b);
  while (b.sim.recorder.state === 'rec') b.step();
  b.lookAt([0, 0.1, 0]); b.attract(); b.wait(1.5); check('revenu au sol', gravityKey(b.p.g) === '-y' && b.p.grounded, b);
  b.walkTo([-5, 0, 2.5]); b.lookAt([-7.95, 2.5, 2.5]); b.attract(); b.wait(1.2);
  check('sur le mur ouest', gravityKey(b.p.g) === '-x' && b.p.grounded, b);
  b.walkTo([0, 6.3, -2.4]); b.lookAt([-7, 5.91, -4.5]); b.interact(); check('cube de la corniche pris', !!b.p.carrying, b);
  b.lookAt([0, 0.1, 0]); b.attract(); b.wait(1.5); check('revenu au sol avec le cube', gravityKey(b.p.g) === '-y' && !!b.p.carrying, b);
  b.walkTo([4, 0, 2]); b.lookAt([4, 0.5, 4]); b.wait(0.5); b.interact(); b.wait(1);
  check('p2 enfoncée', b.sim.plate('p2').pressed, b);
  b.wait(1.5); check('porte ouverte (écho sur p1 + cube sur p2)', b.sim.doors[0].open > 0.9, b);
  b.obs = () => true;
  b.walkTo([0, 0, 7.5]); b.walkTo([0, 0, 20]);
});


// Prend un cube « à l'échelle », se place, vise un point et le lâche (la taille dépend de la distance visée)
function saisir(b, cubeIdx, depuis) {
  const cube = b.sim.cubes[cubeIdx];
  b.walkTo(depuis, { tol: 0.2 });
  for (let i = 0; i < 90 && !b.p.carrying; i++) { b.lookAt(cube.body.c); b.step({ interact: i === 10 }); }
  return !!b.p.carrying;
}
function poser(b, depuis, vise, attente = 1.8) {
  b.walkTo(depuis, { tol: 0.15, lookAt: vise });
  b.fixedLook = true; b.lookAt(vise); b.wait(0.4);
  b.interact(); b.wait(attente);
}

// 8 Échelle
run(8, (b) => {
  b.wait(0.3);
  check('cube saisi', saisir(b, 0, [3, 0, -3.2]), b);
  poser(b, [0, 0, -1.2], [0, 1.4, 11.9]);
  const c = b.sim.cubes[0];
  check(`cube devenu immense (demi-taille ${c.body.h[0].toFixed(2)})`, c.body.h[0] >= 1.0, b);
  check('plaque lourde enfoncée', b.sim.plate('p1').pressed, b);
  b.wait(1.5); check('porte ouverte', b.sim.doors[0].open > 0.9, b);
  b.fixedLook = false;
  b.walkTo([7.5, 0, -3]); b.walkTo([14, 0, -3]);
});

// 9 Gabarit
run(9, (b) => {
  b.wait(0.3);
  // le cube de l'autre côté de la fente, pris à travers
  check('cube derrière la fente saisi', saisir(b, 1, [0, 0, 1.4]), b);
  // pose minuscule, de près, sur la plaque claire
  poser(b, [-5, 0, -1.3], [-5, 0.12, -3]);
  const petit = b.sim.cubes[1];
  check(`cube minuscule (demi-taille ${petit.body.h[0].toFixed(2)})`, petit.body.h[0] <= 0.3, b);
  check('plaque claire enfoncée', b.sim.plate('p2').pressed, b);
  b.fixedLook = false;
  check('second cube saisi', saisir(b, 0, [3, 0, -3.2]), b);
  poser(b, [0, 0, -1.2], [0, 2.3, 12.9]);
  const grand = b.sim.cubes[0];
  check(`cube immense (demi-taille ${grand.body.h[0].toFixed(2)})`, grand.body.h[0] >= 1.0, b);
  check('plaque lourde enfoncée', b.sim.plate('p1').pressed, b);
  b.wait(1.5); check('porte ouverte (deux plaques)', b.sim.doors[0].open > 0.9, b);
  b.fixedLook = false;
  b.walkTo([7.5, 0, -3]); b.walkTo([14, 0, -3]);
});

// 10 Point de vue
run(10, (b) => {
  b.wait(0.3);
  check('le pont n\'existe pas encore', !b.sim.illusions[0].done, b);
  b.walkTo([0, 0, -6.2 + 1]); // pas sur l'anneau
  b.walkTo([0, 0, -2.2], { tol: 0.2 }); // de côté : on regarde ailleurs
  b.look = [1, 0, 0]; b.wait(0.2);
  check('regarder ailleurs ne fait rien', !b.sim.illusions[0].done, b);
  b.walkTo([0, 0, -3], { tol: 0.2, lookAt: [0, -0.25, 7] }); b.wait(0.3);
  check('pont aligné depuis le bon point', b.sim.illusions[0].done, b);
  b.walkTo([0, 0, 13], { jumpWhenStuck: false });
  check('pont traversé sans tomber', !b.events.includes('respawn'), b);
  b.walkTo([0, 0, 14.5], { tol: 0.2, lookAt: [0, 1.4, 22] }); b.wait(0.3);
  check('escalier aligné', b.sim.illusions[1].done, b);
  b.walkTo([0, 3, 29], { timeout: 20 });
});

// 11 Trompe-l'œil
run(11, (b) => {
  b.wait(0.3);
  b.walkTo([0, 0, -4], { tol: 0.2, lookAt: [0, -0.25, 6] }); b.wait(0.3);
  check('premier pont', b.sim.illusions[0].done, b);
  b.walkTo([0, 0, 13], { jumpWhenStuck: false });
  check('arrivé sur le palier', b.p.body.c[2] > 10 && !b.events.includes('respawn'), b);
  check('cube du palier saisi', saisir(b, 0, [2.5, 0, 12]), b);
  poser(b, [0, 0, 12], [4.2, 0.12, 35.5]);
  const c = b.sim.cubes[0];
  check(`cube immense de l'autre côté du vide (demi-taille ${c.body.h[0].toFixed(2)}, z=${c.body.c[2].toFixed(1)})`, c.body.h[0] >= 1.0 && c.body.c[2] > 30, b);
  check('plaque lourde enfoncée au loin', b.sim.plate('p1').pressed, b);
  b.fixedLook = false;
  b.walkTo([0, 0, 12], { tol: 0.2, lookAt: [0, -0.25, 24] }); b.wait(0.3);
  check('second pont', b.sim.illusions[1].done, b);
  b.walkTo([0, 0, 31.5], { jumpWhenStuck: false });
  check('autre rive atteinte', b.p.body.c[2] > 30.5 && !b.events.includes('respawn'), b);
  b.walkTo([0, 0, 39]);
  b.wait(1); check('porte ouverte', b.sim.doors[0].open > 0.9, b);
  b.walkTo([0, 0, 44], { timeout: 15 });
});

// 12 Paradoxe
run(12, (b) => {
  b.wait(0.3);
  b.walkTo([0, 0, -2.5], { tol: 0.2, lookAt: [0, -0.25, 5] }); b.wait(0.3);
  check('pont d\'illusion', b.sim.illusions[0].done, b);
  b.walkTo([0, 0, 9], { jumpWhenStuck: false });
  check('dans le hall', b.p.body.c[2] > 8 && !b.events.includes('respawn'), b);
  check('cube du plafond saisi', saisir(b, 0, [-3.5, 0, 10]), b);
  poser(b, [0, 0, 11.5], [0, 10.9, 16], 3);
  const c = b.sim.cubes[0];
  check(`cube immense tombé vers le haut (demi-taille ${c.body.h[0].toFixed(2)}, y=${c.body.c[1].toFixed(1)})`, c.body.h[0] >= 1.0 && c.body.c[1] > 7, b);
  check('plaque du plafond enfoncée', b.sim.plate('pH').pressed, b);
  b.wait(1.2); check('porte ouverte', b.sim.doors[0].open > 0.9, b);
  b.fixedLook = false;
  b.walkTo([0, 0, 19]); b.walkTo([0, 0, 26]);
  b.lookAt([0, 2, 28.95]); b.attract(); b.wait(1.5);
  check('sol = paroi du fond', gravityKey(b.p.g) === '+z' && b.p.grounded, b);
  b.walkTo([0, 9, 28.1], { timeout: 15 });
});

console.log(`\n${results.filter(Boolean).length}/${results.length} dimensions résolues par la simulation`);
