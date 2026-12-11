import * as THREE from 'three';
import { ROOMS } from './rooms.js';
import { Sim, PHYS } from './core/sim.js';
import { gravityVector, gravityKey } from './core/physics.js';
import { RoomView, panelGravity } from './view/roomview.js';
import { PortalView } from './view/portals.js';
import { Look } from './view/look.js';
import { skyTexture, GRAV_COLORS } from './view/style.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';

// ---------------------------------------------------------------------------
// Rendu
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.05, 420);
scene.add(camera);

const look = new Look(camera);
const sound = new Sound();
const ui = new UI();
const keys = new Set();

const STEP = 1 / 60;
let state = 'title'; // title | playing | paused | transition | end
let roomIndex = 0;
let sim = null;
let view = null;
let portals = null;
let skyTex = null;
let acc = 0;
let pendingInteract = false;
let pendingAttract = false;
let jumpBuffer = 0;
let snapEye = true;
let roomTime = 0;
let totalTime = 0;
let scaleTipShown = false;

const progress = loadProgress();
const settings = loadSettings();
applySettings();

// ---------------------------------------------------------------------------
// Sauvegarde
// ---------------------------------------------------------------------------
function loadProgress() {
  try {
    return { unlocked: 0, done: [], temps: {}, ...JSON.parse(localStorage.getItem('paradox-progression') || '{}') };
  } catch {
    return { unlocked: 0, done: [], temps: {} };
  }
}

function saveProgress() {
  try {
    localStorage.setItem('paradox-progression', JSON.stringify(progress));
  } catch {
    /* rien */
  }
}

function loadSettings() {
  const def = { sens: 1, fov: 78, quality: 1 };
  try {
    return { ...def, ...JSON.parse(localStorage.getItem('paradox-options') || '{}') };
  } catch {
    return def;
  }
}

function applySettings() {
  look.sensitivity = 0.0022 * settings.sens;
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
  resize();
  document.getElementById('opt-sens').value = settings.sens;
  document.getElementById('opt-fov').value = settings.fov;
  document.getElementById('opt-quality').value = String(settings.quality);
  document.getElementById('opt-vol').value = sound.volume;
  try {
    localStorage.setItem('paradox-options', JSON.stringify(settings));
  } catch {
    /* rien */
  }
}

document.getElementById('opt-sens').oninput = (e) => { settings.sens = Number(e.target.value); applySettings(); };
document.getElementById('opt-fov').oninput = (e) => { settings.fov = Number(e.target.value); applySettings(); };
document.getElementById('opt-quality').onchange = (e) => { settings.quality = Number(e.target.value); applySettings(); };
document.getElementById('opt-vol').oninput = (e) => sound.setVolume(Number(e.target.value));

// ---------------------------------------------------------------------------
// Dimensions
// ---------------------------------------------------------------------------
function loadRoom(index) {
  roomIndex = index;
  const room = ROOMS[index];
  view?.dispose();
  portals?.dispose();
  skyTex?.dispose();

  sim = new Sim(room);
  view = new RoomView(scene, room, sim);
  portals = new PortalView(renderer, scene, sim);
  skyTex = skyTexture(room.palette.ciel);
  scene.background = skyTex;
  scene.fog = new THREE.Fog(room.palette.ciel[1], 40, 230);

  look.reset(gravityVector(sim.player.g), room.depart.yaw, sim.eye());
  snapEye = true;
  acc = 0;
  roomTime = 0;
  ui.setRoom(room);
  ui.setGravity(gravityKey(sim.player.g));
  sound.setRoom(index);
  if (index > progress.unlocked) {
    progress.unlocked = index;
    saveProgress();
  }
}

function enterRoom(index) {
  sound.ensure();
  loadRoom(index);
  ui.showScreen(null);
  ui.card(ROOMS[index]);
  state = 'playing';
  lockPointer();
}

function completeRoom() {
  const room = ROOMS[roomIndex];
  state = 'transition';
  sound.exit();
  ui.solved();
  if (!progress.done.includes(room.id)) progress.done.push(room.id);
  const best = progress.temps[room.id];
  if (!best || roomTime < best) progress.temps[room.id] = Math.round(roomTime);
  if (roomIndex + 1 < ROOMS.length) progress.unlocked = Math.max(progress.unlocked, roomIndex + 1);
  saveProgress();

  setTimeout(() => ui.fade(true), 1600);
  setTimeout(() => {
    ui.hideSolved();
    if (roomIndex + 1 >= ROOMS.length) {
      ui.fade(false);
      state = 'end';
      document.exitPointerLock?.();
      const min = Math.floor(totalTime / 60);
      ui.end(`Les ${ROOMS.length} dimensions résolues en ${min} min ${String(Math.floor(totalTime % 60)).padStart(2, '0')} s.`);
      return;
    }
    loadRoom(roomIndex + 1);
    ui.card(ROOMS[roomIndex]);
    ui.fade(false);
    state = 'playing';
  }, 2400);
}

function restartRoom() {
  loadRoom(roomIndex);
  ui.message('Dimension réinitialisée');
}

function toMenu() {
  state = 'title';
  document.exitPointerLock?.();
  ui.showScreen('title');
  ui.renderTitle(progress, (i) => enterRoom(i));
}

// ---------------------------------------------------------------------------
// Entrées
// ---------------------------------------------------------------------------
function lockPointer() {
  const p = renderer.domElement.requestPointerLock?.();
  if (p && p.catch) p.catch(() => {});
}

document.getElementById('btn-continue').onclick = () => enterRoom(Math.min(progress.unlocked, ROOMS.length - 1));
document.getElementById('btn-new').onclick = () => {
  totalTime = 0;
  enterRoom(0);
};
document.getElementById('btn-resume').onclick = () => {
  ui.showScreen(null);
  state = 'playing';
  lockPointer();
};
document.getElementById('btn-restart').onclick = () => {
  restartRoom();
  ui.showScreen(null);
  state = 'playing';
  lockPointer();
};
document.getElementById('btn-menu').onclick = toMenu;
document.getElementById('btn-end-menu').onclick = toMenu;

renderer.domElement.addEventListener('mousedown', (e) => {
  if (state !== 'playing') return;
  if (document.pointerLockElement !== renderer.domElement) {
    lockPointer();
    return;
  }
  if (e.button === 0) pendingAttract = true;
  if (e.button === 2) pendingInteract = true;
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== renderer.domElement && state === 'playing') {
    state = 'paused';
    ui.showScreen('pause');
  }
});

document.addEventListener('mousemove', (e) => {
  if (state === 'playing' && document.pointerLockElement === renderer.domElement) look.look(e.movementX, e.movementY);
});

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyM') sound.toggleMute();
  if (state !== 'playing') return;
  if (e.code === 'Space') {
    e.preventDefault();
    jumpBuffer = 0.12;
  }
  if (e.code === 'KeyE' && !e.repeat) pendingInteract = true;
  if (e.code === 'KeyR' && !e.repeat) restartRoom();
  if (e.code === 'KeyH' && !e.repeat) ui.toggleHint();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
function buildInput() {
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const eye = sim.eye();
  const fwd = look.forward();
  return {
    wish: look.wish(f, s),
    jump: jumpBuffer > 0,
    interact: pendingInteract,
    attract: pendingAttract,
    ray: { o: eye, d: fwd },
    carryTarget: eye.map((v, i) => v + fwd[i] * PHYS.carryDist),
  };
}

function handleEvents(events) {
  for (const ev of events) {
    switch (ev.type) {
      case 'gravity':
        look.setGravity(gravityVector(sim.player.g));
        ui.setGravity(ev.g);
        sound.gravity();
        break;
      case 'teleport':
        look.yaw += ev.theta;
        snapEye = true;
        sound.teleport();
        break;
      case 'respawn':
        look.reset(gravityVector(sim.player.g), ROOMS[roomIndex].depart.yaw, sim.eye());
        ui.setGravity(gravityKey(sim.player.g));
        snapEye = true;
        sound.respawn();
        ui.message('Tu as chuté hors des lois. Retour au départ.');
        break;
      case 'jump': sound.jump(); break;
      case 'land': sound.land(ev.force); break;
      case 'pick':
        sound.pick();
        if (ev.echelle && !scaleTipShown) {
          scaleTipShown = true;
          ui.message('Sa taille suit la distance : pose-le loin pour qu\'il grandisse, près pour qu\'il rapetisse.');
        }
        break;
      case 'drop': sound.drop(); break;
      case 'plateOn': sound.plateOn(); break;
      case 'plateOff': sound.plateOff(); break;
      case 'doorOpen': sound.door(true); break;
      case 'doorClose': sound.door(false); break;
      case 'recStart': sound.recStart(); ui.message('Enregistrement… fais ce que ton écho devra refaire.'); break;
      case 'recEnd': sound.recEnd(); ui.message('Ton écho prend le relais.'); break;
      case 'illusion': sound.illusion(); ui.message('Les fragments s\'alignent : la perspective devient réalité.'); break;
      case 'exit': completeRoom(); break;
      default: break;
    }
  }
}

function simulate(dt) {
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    acc -= STEP;
    steps++;
    const input = buildInput();
    pendingInteract = false;
    pendingAttract = false;
    if (input.jump && sim.player.grounded) jumpBuffer = 0;
    handleEvents(sim.update(STEP, input));
    if (state !== 'playing') break;
  }
  if (steps === 5) acc = 0;
  jumpBuffer = Math.max(0, jumpBuffer - dt);
}

// Ce que vise le viseur
function updateAim() {
  if (sim.player.carrying) {
    const sc = sim.player.carrying.echelle;
    ui.aim('carry', 0xffffff, sc ? '[E] Lâcher · plus tu le poses loin, plus il est grand' : '[E] Lâcher le cube');
    return null;
  }
  const hit = sim.raycast(sim.eye(), look.forward(), PHYS.attractRange);
  if (!hit) {
    ui.aim(null);
    return null;
  }
  if (hit.kind === 'panneau') {
    const key = panelGravity(hit.ref, ROOMS[roomIndex].centre || [0, 0, 0]);
    const same = key === gravityKey(sim.player.g);
    ui.aim('panel', GRAV_COLORS[key], same ? '' : 'Clic : faire de cette surface ton sol');
  } else if (hit.kind === 'cube' && hit.t <= PHYS.reach) {
    const c = hit.ref;
    ui.aim('cube', GRAV_COLORS[gravityKey(c.g)], c.mode === 'suiveur' ? '[E] Prendre (il adoptera ta gravité)' : c.echelle ? '[E] Prendre (sa taille suivra la distance)' : '[E] Prendre');
  } else if (hit.kind === 'enregistreur' && hit.t <= PHYS.reach) {
    ui.aim('rec', 0xff5a6e, sim.recorder.state === 'idle' ? '[E] Enregistrer un écho' : '[E] Réenregistrer');
  } else {
    ui.aim(null);
  }
  return hit;
}

// ---------------------------------------------------------------------------
// Boucle
// ---------------------------------------------------------------------------
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * (settings?.quality ?? 1) * 0.75);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  portals?.resize();
}
window.addEventListener('resize', resize);

const clock = new THREE.Clock();

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.1);
  const time = clock.elapsedTime;
  sound.update(dt);
  if (!sim) {
    renderer.render(scene, camera);
    return;
  }

  let target = null;
  if (state === 'playing') {
    roomTime += dt;
    totalTime += dt;
    simulate(dt);
    target = updateAim();
    const r = sim.recorder;
    ui.rec(r && r.state === 'rec' ? `● ENREG.  ${Math.max(0, r.duree - r.t).toFixed(1)} s` : null);
  }

  look.update(dt, sim.eye(), snapEye);
  snapEye = false;
  camera.updateMatrixWorld();

  // observation des blocs quantiques (ce que la caméra voit vraiment)
  const obs = view.computeObservation(camera, sim.eye());
  obs.forEach((o, i) => sim.setObserved(i, o));

  view.sync(time, dt, target);
  portals.render(camera);
  renderer.render(scene, camera);
}

// Écran titre : on affiche le Vestibule en fond
loadRoom(Math.min(progress.unlocked, ROOMS.length - 1));
toMenu();
loop();

// Accès de débogage dans la console : window.paradox
window.paradox = {
  get sim() { return sim; },
  look,
  goto: (i) => enterRoom(i),
  get state() { return state; },
};
