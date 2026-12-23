import '@fontsource/press-start-2p/index.css';
import './style.css';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { renderSprites } from './sprites.js';
import { FaceView, renderFace } from './face.js';
import { cosmo } from './ble.js';
import { createPong } from './pong.js';
import { FOODS } from './foods.js';
import { startMusicWatch } from './music.js';
import { startWater, syncWater } from './water.js';

const $ = (id) => document.getElementById(id);

// ---------- guardar coisas no telemovel ----------
const store = {
  get(k, d = null) {
    try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(k, String(v)); } catch (e) { /* ignorar */ }
  },
};

let name = store.get('name', '');
let faceSel = parseInt(store.get('face', '0'), 10) || 0;
let hunger = parseInt(store.get('hunger', '100'), 10);
if (Number.isNaN(hunger)) hunger = 100;
let mood = 0;
let current = '';
let introReplay = false;

// ---------- caras animadas (uma por ecra) ----------
const homeView = new FaceView($('faceCanvas'));
const introView = new FaceView($('introFace'));
const nameView = new FaceView($('nameFace'));
nameView.setFace(3); // a pedir um nome com olhos de coracao
const views = { scrHome: homeView, scrIntro: introView, scrName: nameView };

function show(id) {
  current = id;
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  Object.entries(views).forEach(([sid, v]) => (sid === id ? v.start() : v.stop()));
  if (id === 'scrHome') refreshHome();
}

// ---------- avisos ----------
let toastTimer = 0;
function toast(text, ms = 2400) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- introducao ----------
const SLIDES = [
  { title: 'OLÁ! EU SOU O Bip', art: 'introFace',
    text: 'Sou uma criatura digital que vive num ecrã pequenino. Tenho olhos, emoções e... muita fome!' },
  { title: 'CUIDA DE MIM', art: 'introBurger',
    text: 'Dá-me de comer, muda-me a cara e faz-me festinhas no sensor de toque. Se te esqueceres de mim, fico triste.' },
  { title: 'VAMOS JOGAR?', art: 'introPong',
    text: 'Desafia-me para um Pong! Se ganhares, fico triste... mas se eu ganhar, danço com confetis!' },
];
let slide = 0;
let typeTimer = 0;
let typing = false;

function typeText(text) {
  const el = $('introText');
  clearInterval(typeTimer);
  el.textContent = '';
  typing = true;
  let i = 0;
  typeTimer = setInterval(() => {
    i++;
    el.textContent = text.slice(0, i);
    if (i >= text.length) { clearInterval(typeTimer); typing = false; }
  }, 26);
}

function showSlide(n) {
  slide = n;
  const s = SLIDES[n];
  ['introFace', 'introBurger', 'introPong'].forEach((id) => $(id).classList.toggle('show', id === s.art));
  $('introTitle').textContent = s.title;
  document.querySelectorAll('#introDots i').forEach((d, i) => d.classList.toggle('on', i === n));
  $('introNext').textContent = n === SLIDES.length - 1 ? 'COMEÇAR ▶' : 'PRÓXIMO ▶';
  typeText(s.text);
}

function startIntro(replay = false) {
  introReplay = replay;
  show('scrIntro');
  showSlide(0);
}

function finishTyping() {
  if (!typing) return false;
  clearInterval(typeTimer);
  $('introText').textContent = SLIDES[slide].text;
  typing = false;
  return true;
}

$('introText').addEventListener('click', finishTyping);
$('introNext').addEventListener('click', () => {
  if (finishTyping()) return;
  if (slide < SLIDES.length - 1) { showSlide(slide + 1); return; }
  store.set('introDone', '1');
  if (introReplay || name) goHome();
  else showName();
});

// ---------- nome ----------
const encoder = new TextEncoder();
function clampName(s) {
  s = s.trim().replace(/\s+/g, ' ');
  let out = '';
  for (const ch of s) {
    if (encoder.encode(out + ch).length > 14) break; // o firmware guarda ate 14 bytes
    out += ch;
  }
  return out;
}

function showName() {
  $('nameInput').value = name;
  $('nameCancel').style.display = name ? '' : 'none';
  show('scrName');
}

$('nameOk').addEventListener('click', () => {
  name = clampName($('nameInput').value) || 'Cosmo';
  store.set('name', name);
  store.set('namePending', cosmo.connected ? '0' : '1'); // mudado sem ligacao: envia depois
  cosmo.send('NAME:' + name);
  goHome();
});
$('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('nameOk').click(); });
$('nameCancel').addEventListener('click', goHome);

// ---------- ecra principal ----------
function goHome() {
  show('scrHome');
}

function renderHunger() {
  const lit = Math.ceil(hunger / 10);
  const bar = $('hungerBar');
  bar.classList.toggle('low', hunger <= 20);
  bar.classList.toggle('mid', hunger > 20 && hunger <= 50);
  bar.querySelectorAll('i').forEach((b, i) => b.classList.toggle('on', i < lit));
  $('hungerTxt').textContent = hunger + '%';
}

function refreshHome() {
  $('homeName').textContent = (name || 'Cosmo').toUpperCase();
  renderHunger();
  homeView.setFace(faceSel);
  homeView.setMood(mood);
  renderBle();
}

let statusOverride = '';
let statusTimer = 0;
function flashStatus(text, ms = 4500) {
  statusOverride = text;
  $('status').textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { statusOverride = ''; renderBle(); }, ms);
}

function renderBle() {
  const s = cosmo.state;
  const dot = $('btDot');
  dot.className = 'dot' + (s === 'on' ? ' on' : s === 'off' ? '' : ' busy');
  $('btnConnectTxt').textContent = { off: 'LIGAR', scanning: 'A PROCURAR', connecting: 'A LIGAR', on: 'DESLIGAR' }[s];
  $('btnConnect').disabled = s === 'scanning' || s === 'connecting';
  if (!statusOverride) {
    $('status').textContent = {
      off: 'SEM LIGAÇÃO AO COSMO',
      scanning: 'A PROCURAR O COSMO...',
      connecting: 'A LIGAR...',
      on: 'LIGADO AO ' + (name || 'COSMO').toUpperCase().slice(0, 12),
    }[s];
  }
}

function friendlyError(e) {
  const m = String((e && e.message) || e || '').toLowerCase();
  if (m.includes('cancel') || m.includes('user')) return 'CANCELADO';
  if (m.includes('permission') || m.includes('denied')) return 'PRECISO DA PERMISSÃO DE BLUETOOTH';
  if (m.includes('not enabled') || m.includes('disabled') || m.includes('powered')) return 'LIGA O BLUETOOTH DO TELEMÓVEL';
  if (m.includes('timeout') || m.includes('not found') || m.includes('no device')) return 'Bip NÃO ENCONTRADO. ESTÁ LIGADO?';
  return 'FALHOU: ' + m.slice(0, 40).toUpperCase();
}

$('btnConnect').addEventListener('click', async () => {
  if (cosmo.state === 'on') { await cosmo.disconnect(); return; }
  try {
    await cosmo.connectNew();
  } catch (e) {
    flashStatus(friendlyError(e));
  }
});

// ---------- comer: menu das comidas ----------
homeView.noFood = true; // a comida que cai e o sprite pixel art, nao o quadrado do OLED

function buildFoods() {
  const grid = $('foodGrid');
  grid.innerHTML = '';
  FOODS.forEach((f, i) => {
    const b = document.createElement('button');
    b.className = 'food-opt';
    b.innerHTML = '<span class="pic"><img alt=""></span><span></span>';
    const img = b.querySelector('img');
    img.src = f.src;
    img.addEventListener('load', () => { img.style.width = img.naturalWidth * 2 + 'px'; });
    b.lastChild.textContent = f.label;
    b.addEventListener('click', () => feedWith(f, i));
    grid.appendChild(b);
  });
}

function openFoods() {
  if (!cosmo.connected) { toast('LIGA O COSMO PRIMEIRO!'); return; }
  if (!$('foodGrid').children.length) buildFoods();
  $('modalFoods').classList.add('open');
}
function closeFoods() { $('modalFoods').classList.remove('open'); }

let flyAnim = null;
/** A comida cai ate a boca do Cosmo e desaparece (mastigada). */
function flyFood(f) {
  const el = $('foodFly');
  const wrap = el.parentElement;
  if (flyAnim) flyAnim.cancel();
  el.src = f.src;
  const go = () => {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    const size = Math.round(w * 0.2);             // maior lado ~20% do ecra
    const k = size / Math.max(el.naturalWidth, el.naturalHeight);
    el.style.width = Math.round(el.naturalWidth * k) + 'px';
    const eh = Math.round(el.naturalHeight * k);
    const x = Math.round(w / 2 - (el.naturalWidth * k) / 2);
    el.style.left = x + 'px';
    const mouth = h * 0.8 - eh / 2;               // altura da boca no ecra
    flyAnim = el.animate([
      { transform: `translateY(${-eh}px) scale(1)`, opacity: 1, offset: 0 },
      { transform: `translateY(${mouth}px) scale(1)`, opacity: 1, offset: 0.7, easing: 'steps(1, end)' },
      { transform: `translateY(${mouth}px) scale(0.55)`, opacity: 1, offset: 0.82 },
      { transform: `translateY(${mouth}px) scale(0.2)`, opacity: 1, offset: 0.92 },
      { transform: `translateY(${mouth}px) scale(0)`, opacity: 0, offset: 1 },
    ], { duration: 1500, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'none' });
  };
  if (el.complete && el.naturalWidth) go(); else el.onload = go;
}

function feedWith(f, i = 0) {
  closeFoods();
  homeView.play('feed');
  flyFood(f);
  cosmo.send('FEED:' + i);   // o firmware desenha a comida certa no OLED
  hunger = 100;
  store.set('hunger', hunger);
  renderHunger();
}

$('btnFeed').addEventListener('click', openFoods);
$('foodsClose').addEventListener('click', closeFoods);

$('btnName').addEventListener('click', showName);
$('btnHelp').addEventListener('click', () => startIntro(true));
$('faceCanvas').addEventListener('click', () => homeView.boop());

// ---------- Bluetooth: mensagens do Cosmo ----------
let synced = { name: false, face: false };

cosmo.onState = (s) => {
  if (s === 'on') { synced = { name: false, face: false }; startMusicWatch(); syncWater(); }
  renderBle();
};

cosmo.onMessage = (cmd, val) => {
  switch (cmd) {
    case 'NAME':
      if (!synced.name) {
        synced.name = true;
        // so impoe o nome da app se foi mudado sem ligacao, ou se o Cosmo ainda nao tem nome;
        // caso contrario mostra o nome que esta guardado no Cosmo
        const push = store.get('namePending') === '1' || !val || val === 'Cosmo';
        store.set('namePending', '0');
        if (push && name && name !== val) { cosmo.send('NAME:' + name); break; }
      }
      name = val || name;
      store.set('name', name);
      $('homeName').textContent = name.toUpperCase();
      renderBle();
      break;
    case 'FACE': {
      const n = parseInt(val, 10) || 0;
      if (!synced.face) {
        synced.face = true;
        // se ja escolheste uma cara na app, a app manda
        if (store.get('face') !== null && n !== faceSel) { cosmo.send('FACE:' + faceSel); break; }
      }
      faceSel = n;
      store.set('face', n);
      homeView.setFace(n);
      markFaceSel();
      break;
    }
    case 'HUNGER':
      hunger = Math.max(0, Math.min(100, parseInt(val, 10) || 0));
      store.set('hunger', hunger);
      renderHunger();
      break;
    case 'MOOD':
      mood = parseInt(val, 10) || 0;
      homeView.setMood(mood);
      break;
    case 'CPADDLE':
      pong.setDevicePaddle(parseFloat(val) || 0);
      break;
    default:
      break;
  }
};

// ---------- escolher cara ----------
const FACES = [
  { sel: 18, label: 'MINHA MÚSICA', expr: 'track' },   // mostra no Cosmo a musica que estas a ouvir
  { sel: 1, label: 'NORMAL', expr: 'normal' },
  { sel: 2, label: 'KAWAII', expr: 'kawaii' },
  { sel: 3, label: 'AMOR', expr: 'cupid' },
  { sel: 4, label: 'ZANGADO', expr: 'angry' },
  { sel: 5, label: 'TRISTE', expr: 'puppy' },
  { sel: 6, label: 'DORMIR', expr: 'sleep' },
  { sel: 7, label: 'PENSAR', expr: 'think' },
  { sel: 8, label: 'CURIOSO', expr: 'curious' },
  { sel: 9, label: 'TETRIS', expr: 'tetris' },
  { sel: 10, label: 'BOCEJO', expr: 'yawn' },
  { sel: 11, label: 'TONTO', expr: 'dizzy' },
  { sel: 12, label: 'CHORAR', expr: 'cry' },
  { sel: 13, label: 'SURPRESA', expr: 'surprise' },
  { sel: 14, label: 'MUSICA', expr: 'music' },
  { sel: 15, label: 'IDEIA', expr: 'idea' },
  { sel: 16, label: 'CONFUSO', expr: 'confused' },
  { sel: 17, label: 'RAGE', expr: 'rage' },
  { sel: 19, label: 'CARRO', expr: 'car' },
];

function buildFaces() {
  const grid = $('faceGrid');
  grid.innerHTML = '';
  const rand = document.createElement('button');
  rand.className = 'face-opt rand';
  rand.dataset.sel = '0';
  rand.innerHTML = '<canvas class="spr" data-spr="dice" data-scale="2"></canvas><span>ALEATÓRIA</span>';
  grid.appendChild(rand);
  FACES.forEach((f) => {
    const b = document.createElement('button');
    b.className = 'face-opt';
    b.dataset.sel = String(f.sel);
    const c = document.createElement('canvas');
    c.className = 'oled';
    b.appendChild(c);
    const s = document.createElement('span');
    s.textContent = f.label;
    b.appendChild(s);
    grid.appendChild(b);
    renderFace(c, f.expr);
  });
  renderSprites(grid);
  grid.querySelectorAll('.face-opt').forEach((b) => {
    b.addEventListener('click', () => {
      applyFace(parseInt(b.dataset.sel, 10));
      closeFaces();
    });
  });
}

function markFaceSel() {
  document.querySelectorAll('#faceGrid .face-opt').forEach((b) => {
    b.classList.toggle('sel', parseInt(b.dataset.sel, 10) === faceSel);
  });
}

function applyFace(n) {
  faceSel = n;
  store.set('face', n);
  homeView.setFace(n);
  markFaceSel();
  cosmo.send('FACE:' + n);
  const label = n === 0 ? 'ALEATÓRIA' : FACES.find((f) => f.sel === n).label;
  toast(cosmo.connected ? 'CARA: ' + label : 'CARA: ' + label + ' (VAI PARA O COSMO QUANDO LIGARES)', 2800);
}

function openFaces() {
  if (!$('faceGrid').children.length) buildFaces();
  markFaceSel();
  $('modalFaces').classList.add('open');
}
function closeFaces() { $('modalFaces').classList.remove('open'); }
$('btnFace').addEventListener('click', openFaces);
$('facesClose').addEventListener('click', closeFaces);

// ---------- Pong ----------
const pong = createPong({
  canvas: $('pongCanvas'),
  msgEl: $('pongMsg'),
  scoreP: $('scoreP'),
  scoreC: $('scoreC'),
  cosmo,
  getName: () => name,
  onNote: (t) => { $('pongNote').textContent = t; },
  onFinish: (who) => {
    goHome();
    homeView.play(who === 'cosmo' ? 'victory' : 'defeat');
  },
});

$('btnPlay').addEventListener('click', () => {
  show('scrPong');
  pong.start();
});
$('btnQuit').addEventListener('click', () => {
  pong.quit();
  goHome();
});

// ---------- botao "voltar" do Android ----------
if (Capacitor.isNativePlatform()) {
  App.addListener('backButton', () => {
    if (cosmo.cancelPick) cosmo.cancelPick();
    else if ($('modalFoods').classList.contains('open')) closeFoods();
    else if ($('modalFaces').classList.contains('open')) closeFaces();
    else if (current === 'scrPong') { pong.quit(); goHome(); }
    else if (current === 'scrName' && name) goHome();
    else if (current === 'scrIntro' && introReplay) goHome();
    else App.exitApp();
  });
}

// ---------- arranque ----------
renderSprites();
if (!store.get('introDone')) startIntro(false);
else if (!name) showName();
else goHome();

startWater({ toast, onThirsty: (t) => { homeView.thirsty = t; } });

setTimeout(() => { if (store.get('cosmoDevice')) cosmo.autoConnect(); }, 700);