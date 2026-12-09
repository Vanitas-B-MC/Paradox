import { ROOMS } from './rooms.js';
import { GRAV_COLORS, GRAV_NAMES } from './view/style.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['title', 'pause', 'end'];
const hex = (h) => `#${h.toString(16).padStart(6, '0')}`;

export class UI {
  constructor() {
    this.lastPrompt = null;
    this.lastAim = null;
  }

  showScreen(name) {
    for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
    $('hud').classList.toggle('hidden', name !== null);
    const slot = name && document.querySelector(`.slot[data-slot="${name}"]`);
    if (slot) slot.appendChild($('options'));
    $('options').classList.toggle('hidden', !slot);
  }

  renderTitle(progress, onPick) {
    const next = Math.min(progress.unlocked, ROOMS.length - 1);
    const started = progress.unlocked > 0 || progress.done.length > 0;
    $('btn-continue').textContent = started ? `Continuer · ${ROOMS[next].nom}` : 'Commencer';
    $('btn-new').classList.toggle('hidden', !started);
    const dims = $('dims');
    dims.innerHTML = '';
    if (!started) return;
    ROOMS.forEach((r, i) => {
      const b = document.createElement('button');
      b.className = `dim${progress.done.includes(r.id) ? ' done' : ''}`;
      b.disabled = i > progress.unlocked;
      b.innerHTML = `<small>DIMENSION ${r.numero}</small><b>${r.nom}</b><span>${i > progress.unlocked ? '???' : r.loi}</span>`;
      b.onclick = () => onPick(i);
      dims.appendChild(b);
    });
  }

  setRoom(r) {
    $('law-num').textContent = `DIMENSION ${r.numero}`;
    $('law-name').textContent = r.nom;
    $('law-text').textContent = r.loi;
    $('hint').textContent = r.indice;
    $('hint').classList.add('hidden');
  }

  card(r) {
    const c = $('card');
    $('card-num').textContent = `DIMENSION ${r.numero}`;
    $('card-name').textContent = r.nom;
    $('card-law').textContent = `« ${r.loi} »`;
    c.classList.remove('hidden');
    c.style.animation = 'none';
    void c.offsetWidth;
    c.style.animation = '';
    clearTimeout(this.cardTimer);
    this.cardTimer = setTimeout(() => c.classList.add('hidden'), 4200);
  }

  solved() {
    const s = $('solved');
    s.classList.remove('hidden');
    s.style.animation = 'none';
    void s.offsetWidth;
    s.style.animation = '';
  }

  hideSolved() {
    $('solved').classList.add('hidden');
  }

  fade(on) {
    $('fade').classList.toggle('on', on);
  }

  toggleHint() {
    $('hint').classList.toggle('hidden');
  }

  setGravity(key) {
    $('grav-dot').style.background = hex(GRAV_COLORS[key]);
    $('grav-name').textContent = GRAV_NAMES[key];
  }

  // Viseur : s'élargit et se colore quand on vise quelque chose d'utilisable
  aim(kind, color, prompt) {
    const key = `${kind}|${color}|${prompt}`;
    if (key === this.lastAim) return;
    this.lastAim = key;
    const cross = $('cross');
    cross.classList.toggle('aim', !!kind);
    cross.style.setProperty('--aim', color != null ? hex(color) : '#2b2236');
    $('prompt').textContent = prompt || '';
  }

  rec(text) {
    $('rec').classList.toggle('hidden', !text);
    if (text) $('rec').textContent = text;
  }

  message(text) {
    const d = document.createElement('div');
    d.textContent = text;
    $('messages').appendChild(d);
    setTimeout(() => d.remove(), 3500);
    while ($('messages').children.length > 2) $('messages').firstChild.remove();
  }

  end(stats) {
    $('end-stats').textContent = stats;
    this.showScreen('end');
  }
}
