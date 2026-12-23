// A cara do Cosmo no telemovel: port do desenho do firmware (OLED 128x64)
import { Oled, UPPER, LOWER } from './oled.js';

const eyeW = 28;
const eyeH = 30;
const eyeR = 8;
const gap = 16;
const CY = 40;
const CORNERS = [[-24, -9], [24, -9], [-24, 8], [24, 8]];

const EXPR_DUR = { sleep: 6500, think: 6000, curious: 7000, tetris: 40000, yawn: 5000, dizzy: 5000, cry: 10500, surprise: 5000, music: 12000, idea: 5500, confused: 7000, rage: 7000 };
const RAND_KINDS = ['sleep', 'think', 'curious', 'tetris', 'yawn', 'dizzy', 'cry', 'surprise', 'music', 'idea', 'confused', 'rage'];
// instante (ms) mostrado nas miniaturas do menu
const THUMB_EL = { car: 3300, think: 2500, tetris: 5000, yawn: 2800, cupid: 2800, puppy: 3000, dizzy: 1500, cry: 1500, surprise: 2500, music: 3000, idea: 4200, confused: 1500, rage: 4500 };
export const ANIM_MS = { feed: 2600, victory: 3400, defeat: 3200 };
// FACE:n do firmware -> expressao
export const FACE_BY_SEL = [null, 'normal', 'kawaii', 'cupid', 'angry', 'puppy', 'sleep', 'think', 'curious', 'tetris', 'yawn', 'dizzy', 'cry', 'surprise', 'music', 'idea', 'confused', 'rage', 'track', 'car'];
// MOOD:n do firmware -> expressao
export const FACE_BY_MOOD = ['normal', 'kawaii', 'sad', 'angry', 'love', 'hungry'];

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const easeOutBack = (t) => {
  t = clamp01(t);
  const c1 = 1.70158, c3 = c1 + 1, u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
};
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- RAGE (FACE:17): explosao de fogo, abre um buraco e so os olhos ficam a arder (igual ao firmware) ----------
const RAGE_Y = 32;

function rageInEye(x, y, ex, leftEye, grow) {
  const w = eyeW + 2 * grow, h = 26 + 2 * grow, r = eyeR + grow;
  const px = x - (ex - grow), py = y - (RAGE_Y - grow);
  if (px < 0 || py < 0 || px >= w || py >= h) return false;
  const dx = Math.max(r - px, px - (w - 1 - r), 0);
  const dy = Math.max(r - py, py - (h - 1 - r), 0);
  if (dx * dx + dy * dy > r * r) return false;
  if (grow === 0) { // sobrancelha zangada
    const bx = leftEye ? px : eyeW - 1 - px;
    if ((y - RAGE_Y + 1) * 27 < bx * 12) return false;
  }
  return true;
}

function rageEyes(o, sh, color) {
  const lx = 64 - gap / 2 - eyeW + sh, rx = 64 + gap / 2 + sh;
  o.color(color);
  for (let y = RAGE_Y; y < RAGE_Y + 26; y++) {
    for (let i = 0; i < eyeW; i++) {
      if (rageInEye(lx + i, y, lx, true, 0)) o.px(lx + i, y);
      if (rageInEye(rx + i, y, rx, false, 0)) o.px(rx + i, y);
    }
  }
  o.color(1);
}

function rageBlast(o, el, R, r) {
  o.color(1);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = x - 64, dy = (y - 38) * 1.3;
      const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const wob = 7 * Math.sin(a * 9 + el / 90) + 5 * Math.sin(a * 5 - el / 70);
      if (d >= R + wob || d <= r + wob - 8) continue;
      if (d < R + wob - 6 && Math.sin(d / 4 - el / 80 + Math.sin(a * 6) * 2) > 0.82) continue;
      o.px(x, y);
    }
  }
}

function rageAura(o, el, sh, k) {
  const lx = 64 - gap / 2 - eyeW + sh, rx = 64 + gap / 2 + sh;
  const spacing = 28 / 5, wd = spacing * 0.95;
  const ups = Math.min(20, Math.ceil(20 * k));
  for (let x = lx - 6; x <= rx + eyeW + 5; x++) {
    const s = Math.floor(x / 28) & 1;
    const col = x % 28;
    const on = [], grow = [];
    for (let up = 0; up < ups; up++) {
      const fl = 1 - up / (20 * k + 0.01);
      const t = el + up * 25;
      let best = 0;
      for (let j = -1; j < 6; j++) {
        const c = (j + 0.5) * spacing + 2 * Math.sin(t / (210 + j * 31) + j * 1.7 + s);
        const d = Math.abs(col - c);
        if (d >= wd) continue;
        const a = 0.5 + 0.5 * Math.sin(t / (95 + j * 17) + j * 2.1 + s);
        const b = 0.5 + 0.5 * Math.sin(t / (41 + j * 9) + j * 1.3);
        const g = 1 - d / wd;
        best = Math.max(best, (0.45 + 0.4 * a + 0.15 * b) * g * (0.4 + 0.6 * g));
      }
      on[up] = fl > 0 && best + fl > 0.95;
      grow[up] = fl > 0 ? Math.floor(3 * fl) : 0;
    }
    for (let y = 0; y < 64; y++) {
      const wx = x + Math.round(2 * Math.sin((y + el / 25) / 3 + x / 6));
      for (let up = 0; up < ups; up++) {
        if (on[up] && (rageInEye(wx, y + up, lx, true, grow[up]) || rageInEye(wx, y + up, rx, false, grow[up]))) {
          o.color(1); o.px(x, y);
          break;
        }
      }
      if (rageInEye(x, y, lx, true, 2) || rageInEye(x, y, rx, false, 2)) { o.color(0); o.px(x, y); } // contorno preto
    }
  }
  o.color(1);
}

function rageFace(o, now, el) {
  const sh = Math.round(Math.sin(now / 35)); // treme de raiva
  const R = 100 * smooth((el - 300) / 1100);
  const r = 100 * smooth((el - 2400) / 1000);
  if (el > 300 && r < 98) rageBlast(o, el, R, r);
  if (el < 2700) {
    rageEyes(o, sh, R > 45 ? 0 : 1); // no meio do fogo os olhos ficam pretos
  } else {
    const k = smooth((el - 2700) / 700);
    if (k > 0.01) rageAura(o, el, sh, k);
    rageEyes(o, sh, 1);
  }
}

// ---------- CHORAR: tempos (ms) e buraco ----------
const CRY_RISE = 2500;
const CRY_DRAIN = 6500;
const CRY_END = 9200;
const HOLE_X = 64, HOLE_Y = 36;
function cryInEye(x, y, ex) { // olho 28x26, topo em y=23, raio 8
  const px = x - ex, py = y - 23;
  if (px < 0 || py < 0 || px >= eyeW || py >= 26) return false;
  const dx = px < eyeR ? eyeR - px : Math.max(0, px - (eyeW - 1 - eyeR));
  const dy = py < eyeR ? eyeR - py : Math.max(0, py - (25 - eyeR));
  return dx * dx + dy * dy <= eyeR * eyeR;
}

// ---------- Tetris (o Cosmo joga sozinho; igual ao firmware) ----------
const TET_W = 10, TET_H = 12, TET_X0 = 44, TET_Y0 = 15, TET_TICK = 55;
const TET_BASE = [
  [[0, 1], [1, 1], [2, 1], [3, 1]], // I
  [[1, 0], [2, 0], [1, 1], [2, 1]], // O
  [[0, 1], [1, 1], [2, 1], [1, 0]], // T
  [[1, 0], [2, 0], [0, 1], [1, 1]], // S
  [[0, 0], [1, 0], [1, 1], [2, 1]], // Z
  [[0, 0], [0, 1], [1, 1], [2, 1]], // J
  [[2, 0], [0, 1], [1, 1], [2, 1]], // L
];
function tetCells(kind, rot) {
  const xs = [], ys = [];
  let minx = 99, miny = 99;
  for (let i = 0; i < 4; i++) {
    let [x, y] = TET_BASE[kind][i];
    for (let r = 0; r < (rot & 3); r++) { const nx = 3 - y; const ny = x; x = nx; y = ny; }
    xs.push(x); ys.push(y);
    minx = Math.min(minx, x); miny = Math.min(miny, y);
  }
  let maxx = 0;
  for (let i = 0; i < 4; i++) { xs[i] -= minx; ys[i] -= miny; maxx = Math.max(maxx, xs[i]); }
  return { xs, ys, w: maxx + 1 };
}

class Tetris {
  constructor(el) {
    this.base = el; this.lastEl = el; this.doneEl = 0; this.tt = 0;
    this.rows = new Array(TET_H).fill(0);
    this.px = 0; this.py = 0; this.rot = 0; this.kind = 0; this.tx = 0; this.trot = 0;
    this.nextKind = Math.floor(Math.random() * 7);
    this.active = false; this.over = false; this.won = false;
    this.willWin = Math.random() < 0.55;
    this.lines = 0; this.flashMask = 0; this.flashTicks = 0;
  }

  fits(kind, rot, x, y) {
    const { xs, ys } = tetCells(kind, rot);
    for (let i = 0; i < 4; i++) {
      const gx = x + xs[i], gy = y + ys[i];
      if (gx < 0 || gx >= TET_W || gy >= TET_H) return false;
      if (gy >= 0 && (this.rows[gy] >> gx) & 1) return false;
    }
    return true;
  }

  score(kind, rot, x) {
    if (!this.fits(kind, rot, x, 0)) return -1e9;
    const { xs, ys } = tetCells(kind, rot);
    let y = 0;
    while (this.fits(kind, rot, x, y + 1)) y++;
    const t = this.rows.slice();
    for (let i = 0; i < 4; i++) t[y + ys[i]] |= 1 << (x + xs[i]);
    let full = 0;
    const t2 = [];
    for (let r = TET_H - 1; r >= 0; r--) { if (t[r] === 0x3ff) full++; else t2.unshift(t[r]); }
    while (t2.length < TET_H) t2.unshift(0);
    let agg = 0, holes = 0, bump = 0, prev = -1;
    for (let c = 0; c < TET_W; c++) {
      let h = 0, seen = false;
      for (let r = 0; r < TET_H; r++) {
        if ((t2[r] >> c) & 1) { if (!seen) { seen = true; h = TET_H - r; } }
        else if (seen) holes++;
      }
      agg += h;
      if (prev >= 0) bump += Math.abs(h - prev);
      prev = h;
    }
    return -0.51 * agg + 1.5 * full - 0.36 * holes - 0.18 * bump;
  }

  choose() {
    let bestR = 0, bestX = 3;
    if (this.willWin) {
      let best = -1e8;
      for (let r = 0; r < 4; r++) {
        const w = tetCells(this.kind, r).w;
        for (let x = 0; x + w <= TET_W; x++) {
          const sc = this.score(this.kind, r, x);
          if (sc > best) { best = sc; bestR = r; bestX = x; }
        }
      }
    } else {
      bestR = Math.floor(Math.random() * 4);
      bestX = Math.floor(Math.random() * (TET_W - tetCells(this.kind, bestR).w + 1));
    }
    this.trot = bestR; this.tx = bestX;
  }

  finish(won) { this.over = true; this.won = won; this.doneEl = this.base + 700 + this.tt; }

  spawn() {
    this.kind = this.nextKind;
    this.nextKind = Math.floor(Math.random() * 7);
    this.choose();
    this.rot = this.trot;
    const w = tetCells(this.kind, this.rot).w;
    this.px = Math.max(0, Math.min(3, TET_W - w));
    this.py = 0;
    if (!this.fits(this.kind, this.rot, this.px, 0)) { this.finish(false); return; }
    this.active = true;
  }

  tick() {
    this.tt += TET_TICK;
    if (this.tt > 30000) { this.finish(false); return; }
    if (this.flashTicks > 0) {
      if (--this.flashTicks === 0) {
        const t2 = [];
        for (let r = TET_H - 1; r >= 0; r--) if (!((this.flashMask >> r) & 1)) t2.unshift(this.rows[r]);
        while (t2.length < TET_H) t2.unshift(0);
        this.rows = t2;
        this.flashMask = 0;
        if (this.willWin && this.lines >= 5) this.finish(true);
      }
      return;
    }
    if (!this.active) { this.spawn(); return; }
    if (this.px !== this.tx) {
      const nx = this.px + (this.tx > this.px ? 1 : -1);
      if (this.fits(this.kind, this.rot, nx, this.py)) { this.px = nx; return; }
    }
    if (this.fits(this.kind, this.rot, this.px, this.py + 1)) { this.py++; return; }
    const { xs, ys } = tetCells(this.kind, this.rot);
    for (let i = 0; i < 4; i++) this.rows[this.py + ys[i]] |= 1 << (this.px + xs[i]);
    this.active = false;
    let mask = 0, cnt = 0;
    for (let r = 0; r < TET_H; r++) if (this.rows[r] === 0x3ff) { mask |= 1 << r; cnt++; }
    if (cnt) { this.flashMask = mask; this.flashTicks = 5; this.lines += cnt; }
  }

  sync(el) {
    this.lastEl = el;
    const t = el - this.base;
    if (t < 700) return;
    const target = t - 700;
    while (!this.over && this.tt + TET_TICK <= target) this.tick();
  }
}

export class FaceView {
  constructor(canvas, opts = {}) {
    this.o = new Oled(canvas);
    this.fixed = opts.fixed || null;
    this.posX = 0; this.posY = 0; this.tx = 0; this.ty = 0;
    this.inited = false;
    this.nextLook = 0; this.nextBlink = 0; this.blinkAt = -1;
    this.lastCorner = -1;
    this.mood = 0;
    this.thirsty = false; // passou 1h sem beber agua
    this.faceSel = 0;
    this.anim = null;
    this.kp = 0; this.kState = 'none'; this.kHoldUntil = 0; this.nextKawaii = 0;
    this.hearts = []; this.nextHeart = 0; this.lastHeartX = 60;
    this.confeti = [];
    this.noFood = false;
    this.rnd = null; this._ek = null; this._et0 = 0; this.tet = null; this.musicVar = 0;
    this.last = 0; this.raf = 0; this.running = false;
  }

  setMood(m) { this.mood = m; }
  setFace(f) { this.faceSel = f; }

  play(kind) {
    this.anim = { kind, t0: performance.now() };
    this.tx = 0; this.ty = 0; // olhos ao centro durante a animacao
    this.hearts = [];
    this.nextHeart = 0;
    if (kind === 'victory') this.initConfeti();
  }

  boop() {
    this.blinkAt = performance.now();
    this.posY -= 5;
  }

  expr() {
    if (this.fixed) return this.fixed;
    if (this.thirsty) return 'sad';
    if (this.faceSel > 0) return FACE_BY_SEL[this.faceSel];
    if (this.rnd) return this.rnd.kind;
    return FACE_BY_MOOD[this.mood] || 'normal';
  }

  // ---------- ciclo ----------
  start() {
    if (this.running) return;
    this.running = true;
    const loop = (t) => {
      if (!this.running) return;
      if (t - this.last >= 33) {
        const dt = Math.min((t - this.last) / 1000, 0.1);
        this.last = t;
        this.step(t, dt);
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  step(now, dt) {
    if (!this.inited) {
      this.inited = true;
      this.nextLook = now + 1000;
      this.nextBlink = now + 2500;
      this.nextKawaii = now + rnd(12000, 20000);
    }
    this.update(now, dt);
    this.draw(now, dt);
  }

  update(now, dt) {
    // olhar para os cantos
    if (now >= this.nextLook) {
      if (Math.random() < 0.4) {
        this.tx = 0; this.ty = 0;
      } else {
        let c;
        do { c = Math.floor(Math.random() * 4); } while (c === this.lastCorner);
        this.lastCorner = c;
        this.tx = CORNERS[c][0];
        this.ty = CORNERS[c][1];
      }
      this.nextLook = now + rnd(3000, 5500);
    }
    // piscar
    if (this.blinkAt < 0 && now >= this.nextBlink) {
      this.blinkAt = now;
      this.nextBlink = now + rnd(3000, 6000);
    }
    const k = 1 - Math.exp(-dt * 14);
    this.posX += (this.tx - this.posX) * k;
    this.posY += (this.ty - this.posY) * k;

    // cara kawaii aleatoria (so com cara "aleatoria" e humor normal)
    const free = !this.anim && !this.thirsty && this.faceSel === 0 && (FACE_BY_MOOD[this.mood] === 'normal');
    if (this.kState === 'none' && !this.rnd && free && now >= this.nextKawaii && this.blinkAt < 0) {
      const r = Math.random() * 100;
      if (r < 40) this.kState = 'in';
      else {
        const kind = RAND_KINDS[Math.min(11, Math.floor((r - 40) / 5))];
        this.rnd = { kind, t0: now, dur: EXPR_DUR[kind] };
        this.musicVar = Math.random() < 0.5 ? 0 : 1;
        this.tx = 0; this.ty = 0;
      }
    }
    const tetEnd = this.rnd && this.rnd.kind === 'tetris' && this.tet && this.tet.over && now - this.rnd.t0 > this.tet.doneEl + 2600;
    if (this.rnd && (!free || tetEnd || now - this.rnd.t0 >= this.rnd.dur)) {
      this.rnd = null;
      this.nextKawaii = now + rnd(12000, 20000);
    }
    if (this.kState === 'in') {
      this.kp += (dt * 1000) / 450;
      if (this.kp >= 1) { this.kp = 1; this.kState = 'hold'; this.kHoldUntil = now + rnd(2500, 4000); }
    } else if (this.kState === 'hold') {
      if (now >= this.kHoldUntil || !free) this.kState = 'out';
    } else if (this.kState === 'out') {
      this.kp -= (dt * 1000) / 350;
      if (this.kp <= 0) { this.kp = 0; this.kState = 'none'; this.nextKawaii = now + rnd(12000, 20000); }
    }

    if (this.anim && now - this.anim.t0 >= ANIM_MS[this.anim.kind]) this.anim = null;
  }

  blinkHeight(now) {
    if (this.blinkAt < 0) return eyeH;
    const t = now - this.blinkAt;
    if (t < 55) return eyeH - (eyeH - 3) * smooth(t / 55);
    if (t < 140) return 3 + (eyeH - 3) * smooth((t - 55) / 85);
    this.blinkAt = -1;
    return eyeH;
  }

  // ---------- desenho ----------
  draw(now, dt = 0.033) {
    const o = this.o;
    o.clear();
    o.color(1);
    const a = this.anim;
    if (a) {
      const el = now - a.t0;
      if (a.kind === 'feed') this.drawFeeding(now, el, dt);
      else if (a.kind === 'victory') this.drawVictory(el, dt);
      else this.drawDefeat(now, el);
    } else {
      const ex = this.expr();
      let el = THUMB_EL[ex] || now;
      if (!this.fixed) {
        if (this.rnd) el = now - this.rnd.t0;
        else {
          if (this._ek !== ex) { this._ek = ex; this._et0 = now; this.musicVar = Math.random() < 0.5 ? 0 : 1; }
          el = now - this._et0;
        }
      }
      this.drawExpr(ex, now, el);
    }
    o.present();
  }

  // CARRO (FACE:19): estrada -> farois -> aquece o motor -> passa por ti no fumo (igual ao firmware)
  carLine(x0, y0, x1, y1) {
    const n = Math.floor(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) + 1;
    for (let i = 0; i <= n; i++) this.carPx(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n));
  }

  carPx(x, y) {
    if (x >= 0 && x < 128 && y >= 0 && y < 64) this.o.px(x, y);
  }

  carRoad(t, speed) {
    this.carLine(0, 20, 127, 20);
    for (const s of [-1, 1]) this.carLine(64 + s * 3, 20, 64 + s * 67, 63);
    for (let i = 0; i < 4; i++) {
      const z = ((t * speed) / 600 + i / 4) % 1;
      const k = z * z, y = 20 + 43 * k, wd = 1 + Math.floor(3 * k);
      for (let d = 0; d < wd; d++) {
        const x = 64 - Math.floor(wd / 2) + d;
        this.carLine(x, y, x, Math.min(63, y + 1 + 9 * k));
      }
    }
  }

  carEye(cx, cy, w, h, r, lid, side) {
    r = Math.min(r, Math.min(w, h) / 2);
    const left = cx - w / 2, top = cy - h / 2;
    const xb = Math.min(127, Math.round(left + w) - 1);
    for (let x = Math.max(0, Math.round(left)); x <= xb; x++) {
      const px = x + 0.5 - left;
      const d = px < r ? r - px : px > w - r ? px - (w - r) : 0;
      const inset = r - Math.sqrt(Math.max(0, r * r - d * d));
      let y0 = top + inset;
      if (lid > 0) {
        const f = Math.min(1, Math.max(0, px / w));
        y0 = Math.max(y0, top + lid * h * (side < 0 ? 0.1 + 0.9 * f : 1 - 0.9 * f));
      }
      const b = Math.min(64, Math.round(top + h - inset));
      for (let y = Math.max(0, Math.round(y0)); y < b; y++) this.o.px(x, y);
    }
  }

  carPair(cx, cy, w, h, g, lid) {
    const o = this.o;
    const off = (g + w) / 2, rad = Math.max(2, w * 0.29);
    for (const s of [-1, 1]) {
      o.color(0);
      this.carEye(cx + s * off, cy, w + 6, h + 6, 10, 0, s);
      o.color(1);
      this.carEye(cx + s * off, cy, w, h, rad, lid, s);
    }
  }

  carPuff(fx, fy, fr) {
    const o = this.o;
    const x = Math.trunc(fx), y = Math.trunc(fy), r = Math.trunc(fr);
    if (r <= 0) return;
    for (let j = -r; j <= r; j++) {
      const py = y + j;
      if (py < 0 || py >= 64) continue;
      for (let i = -r; i <= r; i++) {
        const px = x + i, q = i * i + j * j;
        if (q > r * r || px < 0 || px >= 128) continue;
        const edge = q > (r - 2) * (r - 2);
        let on = r < 9 || !edge ? ((px + py) & 1) === 0 : !(px & 1) && !(py & 1);
        if (r > 15) on = !(px & 1) && !(py & 1);
        if (r < 5) on = true;
        if (on) o.px(px, py);
        else if (!edge && r < 15) { o.color(0); o.px(px, py); o.color(1); }
      }
    }
  }

  carCloud(u, x, y, grow) {
    for (let i = 0; i < 6; i++) {
      const age = (u / 0.9 + i / 6) % 1;
      const s = i & 1 ? -1 : 1;
      this.carPuff(x + s * age * 20, y - (age * 14 * ((i % 3) + 1)) / 2, 2 + age * grow);
    }
  }

  carFace(el) {
    const t = el % 7000;
    this.o.color(1);
    if (t < 1800) {
      const p = Math.pow(t / 1800, 1.8);
      this.carRoad(t, 1);
      const w = 3 + 25 * p;
      this.carPair(64, 21 + 15 * p + 2 * Math.sin(t / 90) * p, w, w, 3 + 13 * p, 0);
    } else if (t < 2600) {
      this.carRoad(0, 1);
      this.carPair(64, 34, 28, 28, 18, 0);
      if (t > 2000 && (t < 2250 || t > 2400)) {
        for (const s of [-1, 1]) {
          const x = 64 + s * 23;
          for (let k = -1; k <= 1; k++) {
            const dx = s * 28 * 0.35 + k * 28 * 0.7;
            for (let q = 0; q < 20; q += 3) {
              const py = 34 + 28 * 0.62 + q, px = x + dx * (0.3 + q / 20);
              if (py < 64) this.carLine(px, py, px + dx * 0.1, py + 1);
            }
          }
        }
      }
    } else if (t < 4000) {
      const u = (t - 2600) / 1000;
      const j = (1 + 2.5 * u) * Math.sin(t / 20);
      const k = smooth(u / 0.4);
      this.carRoad(t, 0.3);
      this.carCloud(u, 22, 54, 4 + 9 * k);
      this.carCloud(u + 0.3, 106, 54, 4 + 9 * k);
      this.carPair(64 + j, 35 + Math.abs(j) * 0.5, 28 + 2 * Math.sin(t / 55), 26 - 3 * k, 18, 0.45 * k);
    } else if (t < 5100) {
      const v = (t - 4000) / 1000;
      const sc = 1 + 3 * v * v;
      this.carRoad(t, 3);
      for (let i = 0; i < 16; i++) this.carPuff((i * 37) % 128, 58 - (i % 4) * 8 - v * 6, 4 + v * 13);
      if (sc < 3.4) this.carPair(64, 35 + v * v * 12, 28 * sc, 24 * sc, 18 * sc, 0.4);
    } else {
      const u = (t - 5100) / 1000;
      if (u < 1) {
        for (let i = 0; i < 22; i++) this.carPuff(((i * 29) % 128) + (i & 1 ? 1 : -1) * u * 90, ((i * 17) % 62) + 2 - u * 14, 15 * (1 - u));
      }
      if (u > 0.25) {
        let h = 30;
        const p = t % 1100;
        if (p < 180) h = Math.max(3, Math.floor((30 * Math.abs(p - 90)) / 90));
        this.carPair(64, 38, 28, h, 16, 0);
      }
    }
  }

  drawExpr(expr, now, el = 0) {
    switch (expr) {
      case 'sleep':
        this.sleepFace(now);
        break;
      case 'think':
        this.thinkFace(el);
        break;
      case 'curious':
        this.curiousFace(now, el);
        break;
      case 'tetris':
        this.tetrisFace(now, el);
        break;
      case 'yawn':
        this.yawnFace(el);
        break;
      case 'dizzy':
        this.dizzyFace(now, el);
        break;
      case 'cry':
        this.cryFace(now, el);
        break;
      case 'surprise':
        this.surpriseFace(now, el);
        break;
      case 'music':
        this.musicFace(now, el);
        break;
      case 'idea':
        this.ideaFace(now, el);
        break;
      case 'confused':
        this.confusedFace(now, el);
        break;
      case 'cupid':
        this.cupidFace(el);
        break;
      case 'puppy':
        this.puppyFace(el);
        break;
      case 'car':
        this.carFace(el);
        break;
      case 'rage':
        rageFace(this.o, now, el);
        break;
      case 'kawaii':
        this.kawaii(1, 0);
        break;
      case 'love':
        this.heartEyes(now);
        break;
      case 'angry':
        this.normalEyes(eyeH, 0);
        this.angryBrows();
        break;
      case 'sad':
        this.normalEyes(eyeH, 4);
        this.sadExtras(now);
        break;
      case 'hungry':
        this.hungry(now);
        break;
      case 'track': // FACE:18: miniatura com nota e linhas de texto; no ecra principal sao os olhos normais
        if (this.fixed) {
          this.note(62, 24);
          this.o.box(30, 36, 68, 4);
          this.o.box(40, 46, 48, 4);
          break;
        }
      // eslint-disable-next-line no-fallthrough
      default: {
        const squash = 1 - smooth(this.kp / 0.35);
        const bob = this.kState === 'hold' ? Math.round(Math.sin(now / 120)) : 0;
        this.normalEyes(this.blinkHeight(now) * squash, bob);
        if (this.kp > 0) this.kawaii(easeOutBack((this.kp - 0.3) / 0.7), bob);
      }
    }
  }


  // ---------- caras extra: dormir / pensar / curioso (port do firmware) ----------
  line2(x0, y0, x1, y1) {
    this.o.line(x0, y0, x1, y1);
    this.o.line(x0, y0 + 1, x1, y1 + 1);
  }

  drawZ(x, y, s, thick) {
    const o = this.o;
    const h = Math.trunc(s / 2);
    o.line(x - h, y - h, x + h, y - h);
    o.line(x + h, y - h, x - h, y + h);
    o.line(x - h, y + h, x + h, y + h);
    if (thick) {
      o.line(x - h, y - h + 1, x + h, y - h + 1);
      o.line(x + h - 1, y - h, x - h - 1, y + h);
      o.line(x - h, y + h - 1, x + h, y + h - 1);
    }
  }

  sleepFace(now) {
    const o = this.o;
    const by = Math.round(Math.sin(now / 700));
    o.rbox(64 - gap / 2 - eyeW, 41 + by, eyeW, 4, 2);
    o.rbox(64 + gap / 2, 41 + by, eyeW, 4, 2);
    const zs = [10, 6, 8];
    for (let i = 0; i < 3; i++) {
      const p = ((now + i * 1000) % 3000) / 3000;
      const x = 92 + p * 22 + Math.sin(p * 7 + i) * 2;
      const y = 36 - p * 30;
      const s = Math.round(4 + (zs[i] - 4) * p);
      if (p > 0.9 || y - s / 2 < 0 || x + s / 2 > 126) continue;
      this.drawZ(Math.round(x), Math.round(y), s, s >= 7);
    }
  }

  // PENSAR: balao de pensamento (?, peixe, coracao, nota) que acaba num visto (igual ao firmware)
  thinkFace(el) {
    const o = this.o;
    el %= EXPR_DUR.think; // com a cara fixa, repete
    o.color(1);
    const g = smooth(el / 900);
    if (g > 0.15) o.disc(70, 34, 2);
    if (g > 0.4) o.disc(78, 28, 3);
    if (g > 0.7) { o.disc(90, 14, 11); o.disc(102, 11, 10); o.disc(113, 16, 9); o.disc(101, 19, 10); }
    const line = (x0, y0, x1, y1) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
        for (let d = -1; d <= 1; d++) o.px(x, y + d);
      }
    };
    if (el >= 900) {
      const k = el < 3700 ? Math.floor((el - 900) / 700) : 4;
      o.color(0);
      if (k === 0) {
        const q = ['.####.', '##..##', '....##', '...##.', '..##..', '..##..', '......', '..##..', '..##..'];
        for (let j = 0; j < q.length; j++) for (let i = 0; i < 6; i++) if (q[j][i] === '#') { o.px(97 + i, 9 + j); o.px(97 + i, 10 + j); }
      } else if (k === 1) {
        for (let y = -5; y <= 5; y++) for (let x = -8; x <= 8; x++) if ((x * x) / 64 + (y * y) / 25 <= 1.05) o.px(100 + x, 15 + y);
        o.tri(106, 15, 113, 9, 113, 21);
        o.color(1); o.disc(96, 13, 1);
      } else if (k === 2) {
        o.disc(98, 12, 4); o.disc(105, 12, 4); o.tri(94, 14, 110, 14, 102, 23);
      } else if (k === 3) {
        o.disc(98, 20, 3); o.box(100, 7, 2, 14); line(101, 8, 108, 11);
      } else {
        line(93, 15, 99, 21); line(99, 21, 110, 8);
      }
      o.color(1);
    }
    if (el < 3700) {
      let h = 22;
      const ph = el % 2300;
      if (ph < 180) h = Math.max(3, Math.floor((22 * Math.abs(ph - 90)) / 90));
      this.eyePair(-14, 48, 24, h, 12);
    } else {
      for (const s of [-1, 1]) o.disc(50 + s * 18, 52, 11);
      o.color(0);
      for (const s of [-1, 1]) o.disc(50 + s * 18, 52, 6);
      o.box(0, 53, 128, 11);
      o.color(1);
    }
  }

  curiousFace(now, el) {
    const o = this.o;
    const kx = [0, -8, -8, 8, 8, 0, 0];
    const ky = [0, 0, 2, 0, 3, 3, 0];
    let fx = 0, fy = 0;
    if (el > 700) {
      const tt = el - 700;
      const idx = Math.floor(tt / 700) % 6;
      const e = smooth(((tt % 700) / 700) * 2.2);
      fx = kx[idx] + (kx[idx + 1] - kx[idx]) * e;
      fy = ky[idx] + (ky[idx + 1] - ky[idx]) * e;
    }
    const ox = Math.round(fx), oy = Math.round(fy);
    o.color(1);
    const mp = el > 500 ? (el - 500) / 300 : 0;
    const mr = Math.round(20 * easeOutBack(mp));
    const mcx = 86 + ox, mcy = 42 + oy;
    if (mr > 3) {
      o.disc(mcx, mcy, mr);
      o.color(0); o.disc(mcx, mcy, mr - 2); o.color(1);
    }
    let h = 26;
    const ph = el % 3000;
    if (el > 900 && ph < 130) h = 26 - Math.round(23 * Math.sin((ph / 130) * Math.PI));
    const lx = 64 - gap / 2 - eyeW + ox;
    const rx = 64 + gap / 2 + ox;
    const y = 42 - Math.floor(h / 2) + oy;
    const r = Math.min(eyeR, Math.floor(h / 2));
    o.rbox(lx, y, eyeW, h, r);
    o.rbox(rx, y, eyeW, h, r);
    const hy = -Math.round((1 - easeOutBack(el / 700)) * 28) - 3;
    o.rbox(20, 14 + hy, 88, 6, 3);
    o.rbox(38, 0 + hy, 52, 17, 5);
    o.color(0);
    o.box(38, 10 + hy, 52, 3);
    o.tri(57, 0 + hy, 71, 0 + hy, 64, 7 + hy);
    o.color(1);
    if (mr >= 15) {
      for (let k = 0; k < 9; k++) {
        const px = Math.round(mcx + 14 + k * 0.9 + Math.sin(now / 260 + k * 0.8) * 1.2);
        const py = Math.round(mcy + 14 + k * 1.1);
        o.px(px, py);
        if (k % 2 === 0) o.px(px + 1, py);
      }
    }
  }

  eyePair(ox, cyy, w, h, gp) {
    if (h < 2) h = 2;
    const o = this.o;
    const r = Math.min(eyeR, Math.floor(h / 2));
    o.rbox(64 + ox - Math.floor(gp / 2) - w, Math.round(cyy - h / 2), w, h, r);
    o.rbox(64 + ox + Math.floor(gp / 2), Math.round(cyy - h / 2), w, h, r);
  }

  // BOCEJO: espreguica-se e tapa a boca com a mao (igual ao firmware)
  yawnOval(cx, cy, rx, ry, y0, y1) {
    if (rx < 1 || ry < 1) return;
    for (let y = Math.max(y0, cy - ry); y <= Math.min(y1, cy + ry); y++) {
      const f = (y - cy) / (ry + 0.5);
      const dx = Math.floor(rx * Math.sqrt(Math.max(0, 1 - f * f)));
      this.o.box(cx - dx, y, 2 * dx + 1, 1);
    }
  }

  yawnFace(el) {
    const o = this.o;
    const t = el % EXPR_DUR.yawn;
    const k = smooth((t - 500) / 900) * (1 - smooth((t - 3600) / 600));
    const ey = 38 - Math.floor(14 * k);
    o.color(1);
    if (k < 0.6) {
      this.eyePair(0, ey, eyeW, Math.floor(30 * (1 - k * 1.4)), 16);
    } else {
      for (const s of [-1, 1]) {
        for (let i = -14; i <= 14; i++) {
          const f = i / 14;
          const y = ey + 2 + Math.floor(8 * Math.sqrt(Math.max(0, 1 - f * f)));
          o.box(64 + s * 24 + i, y - 3, 1, 4);
        }
      }
    }
    if (k > 0.05) {
      const w = Math.floor(10 + 18 * k), h = Math.floor(3 + 24 * k), cy = 48;
      const hw = Math.floor(w / 2), hh = Math.floor(h / 2);
      if (h < 3) o.box(64 - hw, cy, w, 2);
      else {
        this.yawnOval(64, cy, hw, hh, 0, 63);
        if (h > 10) {
          o.color(0); this.yawnOval(64, cy, hw - 3, hh - 3, 0, 63); o.color(1);
          this.yawnOval(64, cy + hh - 3, hw - 7, 9, 0, cy + hh - 5);
        }
      }
    }
    if (t > 1700 && t < 4000) {
      const p = smooth((t - 1700) / 400) * (1 - smooth((t - 3500) / 500));
      const pat = t > 2200 && t < 3300 ? 3 * Math.sin(t / 90) : 0;
      const y = 80 - 30 * p + pat;
      [0, -3, -2, 1].forEach((d, i) => {
        o.color(0); this.carEye(45 + i * 9 + 5.5, y - 8 + d + 11, 11, 22, 5, 0, 1);
        o.color(1); this.carEye(46 + i * 9 + 4.5, y - 7 + d + 10, 9, 20, 4, 0, 1);
      });
      this.carEye(64, y + 12, 38, 20, 6, 0, 1);
      this.carEye(85, y + 11, 18, 10, 5, 0, 1);
    }
  }

  // AMOR (FACE:3): o cupido acerta no coracao e os olhos viram coracoes (igual ao firmware)
  cupidFace(el) {
    const o = this.o;
    const t = el % 5000;
    o.color(1);
    const line = (a, b, c, d) => this.carLine(a, b, c, d);
    if (t < 1600) {
      const u = t / 1600;
      const look = t < 900 ? -6 : Math.trunc(-6 + (12 * (t - 900)) / 700);
      let h = 28;
      const p = t % 1300;
      if (p < 180) h = Math.max(3, Math.floor((28 * Math.abs(p - 90)) / 90));
      this.eyePair(look, 44, 26, h, 18);
      this.heart(64, 18, 2.0);
      const x = -20 + u * 70, y = 28 - u * 12;
      line(x - 22, y + 7, x, y); line(x - 22, y + 8, x, y + 1);
      for (let i = 0; i <= 5; i++) line(x + 7, y - 2, x - 3 + i * 0.6, y - 3 + i * 1.6);
      for (const k of [0, 4]) { line(x - 22 + k, y + 7, x - 27 + k, y + 3); line(x - 22 + k, y + 7, x - 25 + k, y + 12); }
    } else {
      const u = (t - 1600) / 1000;
      const j = Math.round(5 * Math.exp(-u * 5) * Math.sin(u * 40));
      const s = 2.3 * smooth(u / 0.25) * (1 + 0.12 * Math.exp(-(t % 600) / 90));
      for (const i of [-1, 1]) this.heart(64 + i * 26 + j, 47, s);
      this.heart(64 + j, 17, 2.0);
      for (let d = 0; d < 2; d++) { line(31 + j, 27 + d, 54 + j, 19 + d); line(72 + j, 11 + d, 92 + j, 2 + d); }
      for (let i = 0; i <= 7; i++) line(99 + j, 0, 89 + j + i * 0.4, i);
      if (u < 0.5) {
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4, r = 14 + u * 60;
          const hx = Math.trunc(64 + r * Math.cos(a) * 1.4), hy = Math.trunc(15 + r * Math.sin(a));
          if (hx > 6 && hx < 122 && hy > 6 && hy < 58) this.heart(hx, hy, 0.6);
        }
      }
    }
  }

  // TRISTE (FACE:5): olhinhos de cachorro, cheios de agua, e uma lagrima (igual ao firmware)
  puppyFace(el) {
    const o = this.o;
    const t = el % 6000;
    const k = smooth(t / 900);
    const j = t > 1500 ? Math.round(Math.sin(t / 45) * k) : 0;
    const w = 28 + 8 * k, h = 30 + 10 * k;
    for (const s of [-1, 1]) {
      const x = 64 + s * (10 + w / 2) + j, y = 34;
      o.color(1);
      this.carEye(x, y, w, h, 8, 0, s);
      const xo = Math.trunc(x + s * (w / 2 + 2)), xi = Math.trunc(x - s * (w / 2 + 2)), top = Math.trunc(y - h / 2);
      o.color(0);
      o.tri(xi, top - 3, xo, top - 3, xo, top - 3 + Math.floor(14 * k));
      if (k > 0.5) {
        o.disc(Math.trunc(x) - 6, y - 5, 6);
        o.disc(Math.trunc(x) + 7, y + 9, 3);
        o.disc(Math.trunc(x + 5 + Math.sin(t / 100 + s) * 1.5), y - 9, 2);
      }
      o.color(1);
    }
    if (t > 2000) {
      o.color(0);
      for (let x = 10; x < 118; x++) {
        const y = Math.trunc(47 + 2 * Math.sin(x / 4 + t / 120));
        this.carPx(x, y); this.carPx(x, y + 1);
      }
      o.color(1);
    }
    if (t > 3400) {
      const u = (t - 3400) / 1000;
      const y = Math.trunc(48 + u * u * 14), r = Math.trunc(2 + Math.min(2, u * 3));
      if (y < 60) { o.disc(100, y, r); o.tri(100 - r, y, 100 + r + 1, y, 100, y - Math.trunc(r * 2.4)); }
    }
  }

  dot2(x, y) {
    if (x >= 0 && x < 127 && y >= 0 && y < 63) this.o.box(x, y, 2, 2);
  }

  // TONTO: espiral de hipnose no ecra todo -> olhos a cambalear -> volta ao normal (igual ao firmware)
  dizzyFace(now, el) {
    const o = this.o;
    el %= EXPR_DUR.dizzy; // com a cara fixa, repete
    o.color(1);
    if (el < 3300) {
      const rot = el / 110;
      let th = 0.3;
      while (th < 29.4) {
        const r = th * 2.6;
        this.dot2(Math.round(64 + r * Math.cos(th - rot) * 1.25), Math.round(32 + r * Math.sin(th - rot)));
        th += 1.1 / Math.max(r, 3);
      }
      return;
    }
    const w = 1 - smooth((el - 3300) / 1500);
    for (let i = 0; i < 2; i++) {
      const ph = i * Math.PI;
      const x = Math.round(64 + (i ? 23 : -23) + 9 * w * Math.sin(el / 120 + ph));
      const y = Math.round(36 + 8 * w * Math.cos(el / 150 + ph));
      o.disc(x, y, 13);
      o.color(0);
      for (let a = 0; a < 15; a += 0.12) {
        const r = a * 0.75 * w;
        if (w > 0.15 && r < 11) this.dot2(Math.round(x + r * Math.cos(a - el / 90)), Math.round(y + r * Math.sin(a - el / 90)));
      }
      o.color(1);
    }
  }

  // chora -> as lagrimas enchem o ecra -> um buraco suga tudo -> volta a si (igual ao firmware)
  cryFace(now, el) {
    el %= EXPR_DUR.cry; // com a cara fixa, repete
    const sh = Math.round(Math.sin(now / 45));
    if (el < CRY_DRAIN) {
      this.cryWeep(now, el, sh);
      if (el > CRY_RISE) this.cryFlood(now, el, sh);
    } else if (el < CRY_END) {
      this.cryDrain(el);
    } else {
      const t = el - CRY_END;
      this.cryHole(Math.round(10 * (1 - smooth(t / 500))), el); // o buraco fecha
      if (t > 400) { // os olhos voltam
        let h = Math.round(eyeH * easeOutBack((t - 400) / 400));
        if (t > 900 && t < 1040) h = 3; // pisca, aliviado
        if (h >= 2) this.eyePair(0, CY, eyeW, h, gap);
      }
    }
  }

  cryWeep(now, el, sh) {
    const o = this.o;
    const ey = 36, h = 26;
    this.eyePair(sh, ey, eyeW, h, gap);
    const lx = 64 + sh - gap / 2 - eyeW;
    const rx = 64 + sh + gap / 2;
    const top = ey - h / 2;
    o.color(0);
    o.tri(lx - 1, top - 1, lx + 17, top - 1, lx - 1, top + 11);
    o.tri(rx + eyeW, top - 1, rx + eyeW - 18, top - 1, rx + eyeW, top + 11);
    o.color(1);
    const by = ey + h / 2;
    for (let i = 0; i < 2; i++) {
      const px = i === 0 ? lx + 5 : rx + eyeW - 5;
      for (let j = 0; j < 3; j++) {
        const p = ((now + j * 200 + i * 100) % 600) / 600;
        const yy = by - 1 + Math.round(p * (62 - by));
        o.disc(px, yy, 2); o.px(px, yy - 3);
      }
    }
    const pw = Math.min(128, 10 + Math.floor(el / 20)); // poca a crescer
    o.box(64 - Math.floor(pw / 2), 61, pw, 3);
  }

  cryFlood(now, el, sh) {
    const o = this.o;
    const level = 68 - 76 * smooth((el - CRY_RISE) / 3000);
    const lx = 64 + sh - gap / 2 - eyeW;
    const rx = 64 + sh + gap / 2;
    for (let x = 0; x < 128; x++) {
      const wave = 2.2 * Math.sin(x / 9 + now / 180) + 1.2 * Math.sin(x / 5 - now / 130);
      const top = Math.max(0, Math.min(64, Math.round(level + wave)));
      if (top >= 64) continue;
      o.color(1);
      o.box(x, top, 1, 64 - top);
      o.color(0); // olhos debaixo de agua ficam pretos
      for (let y = Math.max(top + 1, 23); y < 49; y++) {
        if (cryInEye(x, y, lx) || cryInEye(x, y, rx)) o.px(x, y);
      }
    }
    o.color(0); // bolhas
    for (let i = 0; i < 7; i++) {
      const bx = (i * 41 + 9) % 124 + 2;
      const by = 66 - ((Math.floor(now / 28) + i * 23) % 70);
      const r = 1 + (i % 3);
      if (by - r > level + 4 && by - r >= 0 && by + r < 64) {
        for (let a = 0; a < 6.28; a += 0.35) o.px(bx + Math.round(r * Math.cos(a)), by + Math.round(r * Math.sin(a)));
      }
    }
    o.color(1);
  }

  cryHole(r, el) {
    if (r < 2) return;
    const o = this.o;
    o.color(0);
    o.disc(HOLE_X, HOLE_Y, r + 2);
    o.color(1);
    for (let a = 0; a < 6.28; a += 0.08) o.px(HOLE_X + Math.round(r * Math.cos(a)), HOLE_Y + Math.round(r * Math.sin(a)));
    for (let i = 0; i < 6; i++) {
      const a = el / 90 + i * 1.047;
      const rr = r * (0.25 + 0.1 * i);
      o.px(HOLE_X + Math.round(Math.cos(a) * rr), HOLE_Y + Math.round(Math.sin(a) * rr));
    }
  }

  cryDrain(el) {
    const o = this.o;
    const p = (el - CRY_DRAIN) / (CRY_END - CRY_DRAIN);
    const R = 112 * (1 - smooth(p)); // raio de agua que sobra
    const t = el * 0.012;
    o.color(1);
    for (let y = 0; y < 64; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const dx = x + 1 - HOLE_X, dy = y + 1 - HOLE_Y;
        const d = Math.hypot(dx, dy);
        const a = 3 * Math.atan2(dy, dx);
        if (d >= R * (1 + 0.28 * Math.sin(a + d * 0.147 - t))) continue; // bracos em espiral
        if (Math.sin(a + d * 0.22 - t) > 0.82) continue; // riscos do remoinho
        o.box(x, y, 2, 2);
      }
    }
    // os olhos tambem vao pelo buraco abaixo, a rodar
    const q = smooth(p * 1.4);
    const sc = 1 - q;
    const w = Math.round(eyeW * sc), h = Math.round(26 * sc);
    o.color(0);
    for (let s = -1; s <= 1; s += 2) {
      const cx = HOLE_X + Math.round(s * 22 * sc * Math.cos(q * 4));
      const cy = HOLE_Y + Math.round(s * 22 * sc * Math.sin(q * 4));
      if (w >= 2 && h >= 2) {
        o.rbox(cx - Math.floor(w / 2), cy - Math.floor(h / 2), w, h,
               Math.min(eyeR, Math.floor((Math.min(w, h) - 1) / 2)));
      }
    }
    o.color(1);
    this.cryHole(Math.round(10 * smooth(p * 4)), el);
  }

  // SURPRESA: encolhe a pontinhos e rebenta em grande, com "!!" e linhas de choque (igual ao firmware)
  bang(x, y) {
    const o = this.o;
    o.tri(x - 4, y, x + 5, y, x + 1, y + 11);
    o.tri(x - 4, y, x + 1, y + 11, x - 1, y + 11);
    o.box(x - 2, y + 14, 5, 5);
  }

  surpriseFace(now, el) {
    const o = this.o;
    el %= EXPR_DUR.surprise; // com a cara fixa, repete
    o.color(1);
    if (el < 900) { this.eyePair(0, CY, eyeW, eyeH, gap); return; }
    if (el < 1700) {
      const p = smooth((el - 900) / 300);
      this.eyePair(0, CY, eyeW - Math.floor(22 * p), eyeH - Math.floor(24 * p), gap + Math.floor(20 * p));
      if (el > 1100) {
        const n = Math.floor((el - 1100) / 180);
        for (let i = 0; i < n && i < 3; i++) o.disc(54 + i * 10, 16, 2);
      }
      return;
    }
    const u = el - 1700;
    const k = easeOutBack(u / 250);
    const out = 1 - smooth((el - 3900) / 500);
    const j = Math.round(2 * Math.sin(el / 25) * Math.max(0, 1 - u / 1200));
    if (out > 0) {
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12;
        const r0 = 50 + 8 * ((i + Math.floor(el / 80)) % 3);
        const x0 = 64 + r0 * Math.cos(a) * 1.25, y0 = 36 + r0 * Math.sin(a) * 0.72;
        const x1 = 64 + 90 * Math.cos(a), y1 = 36 + 90 * Math.sin(a);
        for (let s = 0; s <= 45; s++) {
          const x = Math.round(x0 + ((x1 - x0) * s) / 45), y = Math.round(y0 + ((y1 - y0) * s) / 45);
          if (x >= 0 && x < 128 && y >= 0 && y < 64) o.px(x, y);
        }
      }
    }
    const w = eyeW + Math.floor(10 * k * out), h = eyeH + Math.floor(10 * k * out);
    this.eyePair(j, 44, w, h, 12);
    const pr = out > 0 ? Math.floor(14 - 10 * smooth(u / 300)) : 0;
    if (pr > 0) {
      o.color(0);
      for (let s = -1; s <= 1; s += 2) o.disc(64 + j + s * (6 + Math.floor(w / 2)), 44, pr);
      o.color(1);
    }
    if (out > 0.5) {
      this.bang(58 + j, 2 + Math.round(2 * Math.sin(el / 90)));
      this.bang(70 + j, 2 + Math.round(2 * Math.cos(el / 90)));
    }
  }

  confusedFace(now, el) {
    const o = this.o;
    const g = smooth(el / 300);
    const sn = Math.sin(now / 500);
    const ox = Math.round(4 * Math.sin(now / 900));
    let hl = Math.round((20 + 2 * sn) * g);
    let hr = Math.round((34 - 2 * sn) * g);
    if (el > 300 && el % 3200 < 120) { hl = 2; hr = 2; }
    hl = Math.max(2, hl); hr = Math.max(2, hr);
    const wl = 28, wr = 30;
    const lx = 64 + ox - 7 - wl;
    const rx = 64 + ox + 7;
    const tl = 46 - Math.floor(hl / 2), tr = 40 - Math.floor(hr / 2);
    o.color(1);
    o.rbox(lx, tl, wl, hl, Math.min(eyeR, Math.floor(hl / 2)));
    o.rbox(rx, tr, wr, hr, Math.min(eyeR, Math.floor(hr / 2)));
    if (hl > 12) {
      o.color(0);
      o.tri(lx + wl, tl - 1, lx - 1, tl - 1, lx + wl, tl + 6);
      o.tri(rx, tr - 1, rx + wr, tr - 1, rx, tr + 12);
      o.color(1);
    }
  }

  // IDEIA: engrenagens aceleram e encravam, clarao, e sai a lampada (igual ao firmware)
  ideaGear(x, y, r, n, rot) {
    const o = this.o;
    for (let i = 0; i < n; i++) {
      const a = rot + (i * 6.28318) / n;
      const c = Math.cos(a), s = Math.sin(a);
      const ax = x + Math.round(-s * 2), ay = y + Math.round(c * 2);
      const bx = x - Math.round(-s * 2), by = y - Math.round(c * 2);
      const ox = Math.round(c * (r + 4)), oy = Math.round(s * (r + 4));
      o.tri(ax, ay, bx, by, ax + ox, ay + oy);
      o.tri(bx, by, bx + ox, by + oy, ax + ox, ay + oy);
    }
    o.disc(x, y, r);
    o.color(0); o.disc(x, y, Math.floor(r / 2)); o.color(1);
    o.disc(x, y, 1);
  }

  ideaBulb(x, y, r) {
    if (r < 3) return;
    const o = this.o;
    o.disc(x, y, r);
    o.box(x - Math.floor(r / 2), y + r - 1, r + 1, Math.floor(r / 2) + 2);
    o.color(0);
    o.hline(x - Math.floor(r / 2), y + r + Math.floor(r / 4), r + 1);
    const k = Math.max(1, Math.floor((r * 3) / 8));
    const k3 = Math.floor(k / 3);
    o.line(x - k, y + k, x - k, y - 1);
    o.line(x - k, y - 1, x - k3, y + k - 1);
    o.line(x - k3, y + k - 1, x + k3, y - 1);
    o.line(x + k3, y - 1, x + k, y + k);
    o.color(1);
  }

  ideaFace(now, el) {
    const o = this.o;
    o.color(1);
    if (el < 3000) {
      const a = el < 2500
        ? el / 600 + (el / 1100) ** 3
        : 2500 / 600 + (2500 / 1100) ** 3 + 0.08 * Math.sin(el / 25);
      const sh = el > 2500 ? Math.round(2 * Math.sin(el / 30)) : 0;
      this.ideaGear(46 + sh, 14, 8, 8, a);
      this.ideaGear(69 + sh, 11, 6, 7, -a * 1.3 + 0.2);
      this.ideaGear(87 + sh, 17, 5, 6, a * 1.6);
      const sq = smooth((el - 1800) / 600);
      this.eyePair(sh, 48, eyeW, 24 - Math.floor(16 * sq), gap);
      if (el > 2500) {
        for (let i = 0; i < 3; i++) o.disc(104 + i * 6, 30 - (Math.floor((el - 2500) / 40) % 14) - i * 3, 2);
      }
      return;
    }
    const u = el - 3000;
    if (u < 200) { // clarao
      o.box(0, 0, 128, 64);
      o.color(0); this.eyePair(0, 46, 30, 30, 14); o.color(1);
      return;
    }
    this.ideaBulb(64, 14, Math.round(11 * easeOutBack((u - 200) / 350)));
    if (u > 500) {
      for (let i = 0; i < 8; i++) {
        const a = u / 500 + i * 0.7854;
        o.line(64 + Math.round(Math.cos(a) * 15), Math.max(0, 14 + Math.round(Math.sin(a) * 15)),
               64 + Math.round(Math.cos(a) * 21), Math.max(0, 14 + Math.round(Math.sin(a) * 21)));
      }
    }
    const amp = Math.max(0, 1 - u / 1500);
    this.eyePair(0, 48 - Math.floor(3 * Math.abs(Math.sin(u / 200)) * amp), eyeW, 28, gap);
  }

  note(x, y) {
    const o = this.o;
    o.disc(x, y, 2);
    o.line(x + 2, y, x + 2, y - 7);
    o.line(x + 2, y - 7, x + 5, y - 5);
  }

  musicFace(now, el) {
    const o = this.o;
    const drop = el < 900 ? 1 - easeOutBack(el / 900) : 0;
    const dy0 = -Math.round(drop * 40);
    const dxs = Math.round(drop * 24);
    let ox = 0, bob = 0, h = eyeH;
    if (el > 1200) {
      const sn = Math.sin(((el - 1200) / 500) * Math.PI);
      ox = Math.round(5 * sn);
      bob = -Math.round(3 * Math.abs(sn));
      h = eyeH - Math.round(6 * Math.abs(sn));
    }
    this.eyePair(ox, 40 + bob, eyeW, h, gap);
    const hx = ox;
    let hy = bob;
    if (this.musicVar === 0) {
      hy += dy0;
      for (let a = 0; a <= Math.PI; a += 0.04) {
        o.box(64 + hx + Math.round(-50 * Math.cos(a)), 42 + hy - Math.round(36 * Math.sin(a)), 2, 3);
      }
      o.rbox(9 + hx, 34 + hy, 10, 22, 3);
      o.rbox(109 + hx, 34 + hy, 10, 22, 3);
    } else {
      for (let s = -1; s <= 1; s += 2) {
        const ex = 64 + s * 52 + hx + s * dxs;
        const ey = 44 + hy;
        o.disc(ex, ey, 3);
        o.line(ex, ey + 2, ex, ey + 5);
        for (let u = 0; u <= 1; u += 0.02) {
          const wx = Math.round(ex + (64 - ex) * u * u);
          let wy = ey + 5 + Math.round((62 - ey - 5) * u) + Math.round(Math.sin(now / 200 + u * 4));
          if (wy > 63) wy = 63;
          o.px(wx, wy);
        }
      }
    }
    if (el > 1200) {
      for (let i = 0; i < 3; i++) {
        const p = ((el + i * 700) % 2100) / 2100;
        const nx = (i % 2 === 0 ? 4 : 120) + Math.round(Math.sin(p * 6) * 2);
        const ny = 52 - Math.round(p * 50);
        if (p < 0.95 && ny > -2) this.note(nx, ny);
      }
    }
  }

  // ---------- TETRIS ----------
  tetrisFace(now, el) {
    const o = this.o;
    let T = this.tet;
    if (!T || el < T.lastEl || (T.doneEl && el > T.doneEl + 2600)) T = this.tet = new Tetris(this.fixed ? 0 : el);
    T.sync(el);
    const t = el - T.base;
    if (T.over && el >= T.doneEl) {
      if (T.won) this.kawaii(1, 0);
      else { this.normalEyes(eyeH, 4); this.sadExtras(now); }
      return;
    }
    const p = smooth(t / 600);
    const w = 28 - Math.round(18 * p);
    let h = 30 - Math.round(22 * p);
    const gp = 16 - Math.round(10 * p);
    const cyy = 40 - Math.round(34 * p);
    let ox = 0;
    if (t >= 700 && T.active) ox = Math.trunc(((T.px - 3) * 5) / 4);
    if (t > 700 && t % 2800 < 110) h = 2;
    this.eyePair(ox, cyy, w, h, gp);
    if (t < 600) return;
    o.box(TET_X0 - 1, TET_Y0, 1, TET_H * 4);
    o.box(TET_X0 + TET_W * 4, TET_Y0, 1, TET_H * 4);
    o.hline(TET_X0 - 1, TET_Y0 + TET_H * 4, TET_W * 4 + 2);
    for (let r = 0; r < TET_H; r++) {
      const fl = (T.flashMask >> r) & 1;
      if (fl && T.flashTicks % 2 === 1) continue;
      for (let c = 0; c < TET_W; c++) {
        if (fl || (T.rows[r] >> c) & 1) o.box(TET_X0 + c * 4, TET_Y0 + r * 4, 3, 3);
      }
    }
    if (T.active) {
      const { xs, ys } = tetCells(T.kind, T.rot);
      for (let i = 0; i < 4; i++) o.box(TET_X0 + (T.px + xs[i]) * 4, TET_Y0 + (T.py + ys[i]) * 4, 3, 3);
    }
    const nx = tetCells(T.nextKind, 0);
    for (let i = 0; i < 4; i++) o.box(94 + nx.xs[i] * 4, 24 + nx.ys[i] * 4, 3, 3);
    for (let i = 0; i < 5; i++) {
      if (i < T.lines) o.box(14, 22 + i * 7, 5, 5);
      else {
        o.hline(14, 22 + i * 7, 5); o.hline(14, 26 + i * 7, 5);
        o.box(14, 22 + i * 7, 1, 5); o.box(18, 22 + i * 7, 1, 5);
      }
    }
  }

  normalEyes(hf, oyExtra = 0, shake = 0) {
    const h = Math.round(hf);
    if (h < 2) return;
    const o = this.o;
    const ox = Math.round(this.posX) + shake;
    const oy = Math.round(this.posY) + oyExtra;
    const lx = 64 - gap / 2 - eyeW + ox;
    const rx = 64 + gap / 2 + ox;
    const y = CY - Math.floor(h / 2) + oy;
    const r = Math.min(eyeR, Math.floor(h / 2));
    o.rbox(lx, y, eyeW, h, r);
    o.rbox(rx, y, eyeW, h, r);
  }

  heart(cx, cy, s) {
    if (s < 0.05) return;
    const o = this.o;
    const r = Math.round(3.5 * s);
    const cxo = Math.round(3 * s);
    const cyo = Math.round(2.5 * s);
    const tip = Math.round(5 * s);
    o.disc(cx - cxo, cy - cyo, r);
    o.disc(cx + cxo, cy - cyo, r);
    o.tri(cx - 2 * cxo - 1, cy - cyo + Math.floor(r / 2),
          cx + 2 * cxo + 1, cy - cyo + Math.floor(r / 2),
          cx, cy + tip);
  }

  kawaii(s, bob) {
    if (s < 0.1) return;
    const o = this.o;
    const ey = 34 + bob;
    const w = Math.round(8 * s);
    const h = Math.round(8 * s);
    const lx = 36, rx = 92;
    o.thick(lx - w, ey - h, lx + w, ey);
    o.thick(lx + w, ey, lx - w, ey + h);
    o.thick(rx + w, ey - h, rx - w, ey);
    o.thick(rx - w, ey, rx + w, ey + h);
    const cr = Math.round(5 * s);
    const cyh = 50 + bob;
    o.disc(24, cyh, cr);
    o.disc(104, cyh, cr);
    if (cr >= 4) {
      o.color(0);
      o.line(22, cyh - 1, 21, cyh + 1);
      o.line(25, cyh - 1, 24, cyh + 1);
      o.line(102, cyh - 1, 101, cyh + 1);
      o.line(105, cyh - 1, 104, cyh + 1);
      o.color(1);
    }
    const mr = Math.round(9 * s);
    const my = 45 + bob;
    o.disc(64, my, mr, LOWER);
    if (mr >= 6) {
      o.color(0);
      o.disc(64, my + mr, Math.floor(mr / 2), UPPER);
      o.color(1);
    }
  }

  heartEyes(now) {
    const o = this.o;
    const pulse = 1 + 0.07 * Math.sin(now / 170);
    const s = 2.6 * pulse;
    const xl = 42, xr = 86, yc = 38;
    o.color(0);
    this.heart(xl, yc, s * 1.15);
    this.heart(xr, yc, s * 1.15);
    o.color(1);
    this.heart(xl, yc, s);
    this.heart(xr, yc, s);
    o.disc(20, 49, 4);
    o.disc(108, 49, 4);
  }

  angryBrows() {
    const o = this.o;
    const ox = Math.round(this.posX), oy = Math.round(this.posY);
    const lx = 64 - gap / 2 - eyeW + ox;
    const rx = 64 + gap / 2 + ox;
    const y = CY - eyeH / 2 + oy;
    o.color(0);
    o.tri(lx - 1, y - 1, lx + eyeW, y - 1, lx + eyeW, y + 13);
    o.tri(rx + eyeW, y - 1, rx - 1, y - 1, rx - 1, y + 13);
    o.color(1);
  }

  sadExtras(now) {
    const o = this.o;
    const ox = Math.round(this.posX), oy = Math.round(this.posY) + 4;
    const lx = 64 - gap / 2 - eyeW + ox;
    const rx = 64 + gap / 2 + ox;
    const y = CY - eyeH / 2 + oy;
    o.color(0);
    o.tri(lx - 1, y - 1, lx + eyeW, y - 1, lx - 1, y + 13);
    o.tri(rx - 1, y - 1, rx + eyeW, y - 1, rx + eyeW, y + 13);
    o.color(1);
    const t1 = Math.floor(now / 50) % 14;
    const t2 = (Math.floor(now / 50) + 7) % 14;
    const y1 = y + eyeH - 8 + t1;
    const y2 = y + eyeH - 8 + t2;
    if (y1 < 63) o.disc(lx + 5, y1, 2);
    if (y2 < 63) o.disc(rx + eyeW - 5, y2, 2);
    // boca triste (arco virado para baixo)
    o.disc(64 + ox, 61, 6, UPPER);
    o.color(0);
    o.disc(64 + ox, 61, 4, UPPER);
    o.color(1);
  }

  hungry(now) {
    const o = this.o;
    this.normalEyes(Math.min(22, this.blinkHeight(now)), 4);
    // boca ondulada
    const wob = Math.round(Math.sin(now / 130));
    for (let i = 0; i < 6; i++) {
      const ya = 55 + ((i % 2 === 0) ? 0 : 2) + wob;
      const yb = 55 + ((i % 2 === 0) ? 2 : 0) + wob;
      o.line(53 + i * 4, ya, 57 + i * 4, yb);
    }
    // gota de suor
    const dy = Math.floor(now / 90) % 10;
    o.disc(112, 10 + dy, 2);
    o.px(112, 6 + dy);
    o.px(112, 7 + dy);
  }

  // ----- animacoes (iguais as do OLED) -----
  frame(x, y, w, h) {
    const o = this.o;
    o.hline(x + 1, y, w - 2);
    o.hline(x + 1, y + h - 1, w - 2);
    o.box(x, y + 1, 1, h - 2);
    o.box(x + w - 1, y + 1, 1, h - 2);
  }

  drawFeeding(now, el, dt) {
    const o = this.o;
    this.normalEyes(eyeH, 0);
    const mw = 24;
    if (Math.floor(el / 190) % 2 === 0) {
      o.color(0);
      o.box(64 - mw / 2, 51, mw, 11);
      o.color(1);
      this.frame(64 - mw / 2, 51, mw, 11);
    } else {
      o.box(64 - mw / 2, 55, mw, 3);
    }
    if (!this.noFood) {   // no telemovel a comida e o sprite, desenhado por cima
      const fy = -8 + Math.floor(el / 10);
      if (fy < 49) {
        o.box(60, fy, 8, 8);
      } else {
        o.disc(58, 61, 1);
        o.disc(71, 62, 1);
      }
    }
    if (el > ANIM_MS.feed * 0.55) {
      if (now >= this.nextHeart) { this.spawnHeart(63); this.nextHeart = now + 130; }
      this.updateHearts(dt);
      this.drawHearts(now);
    }
  }

  spawnHeart(yBase) {
    if (this.hearts.length >= 16) return;
    this.lastHeartX = 8 + ((this.lastHeartX - 8 + 37 + rnd(0, 22)) % 112);
    const size = rnd(0.6, 1.9);
    this.hearts.push({
      x: this.lastHeartX, y: yBase + rnd(0, 6), phase: rnd(0, 6.28), size,
      speed: rnd(18, 30) + size * 12, period: rnd(240, 420), amp: rnd(2, 4.5),
    });
  }

  updateHearts(dt) {
    for (const h of this.hearts) h.y -= h.speed * dt;
    this.hearts = this.hearts.filter((h) => h.y > -6);
  }

  drawHearts(now) {
    for (const h of this.hearts) {
      const sway = Math.sin(now / h.period + h.phase) * h.amp;
      const fade = clamp01((h.y + 6) / 26);
      const grow = clamp01((70 - h.y) / 10);
      const beat = 1 + 0.08 * Math.sin(now / 140 + h.phase);
      const s = h.size * (0.3 + 0.7 * fade) * (0.4 + 0.6 * grow) * beat;
      this.heart(Math.round(h.x + sway), Math.round(h.y), s);
    }
  }

  initConfeti() {
    this.confeti = [];
    for (let i = 0; i < 26; i++) {
      this.confeti.push({
        x: rnd(0, 128), y: rnd(-64, 0), vx: rnd(-9, 10), vy: rnd(22, 48),
        w: Math.floor(rnd(2, 4)), h: Math.floor(rnd(2, 5)),
      });
    }
  }

  drawVictory(el, dt) {
    const o = this.o;
    const t = el / 160;
    const dx = Math.round(Math.sin(t) * 16);
    const dy = -Math.round(Math.abs(Math.sin(t)) * 7);
    const ox = Math.round(this.posX) + dx;
    const oy = Math.round(this.posY) + dy;
    const lx = 64 - gap / 2 - eyeW + ox;
    const rx = 64 + gap / 2 + ox;
    const y = CY - eyeH / 2 + oy;
    o.rbox(lx, y, eyeW, eyeH, eyeR);
    o.rbox(rx, y, eyeW, eyeH, eyeR);
    // sorriso aberto
    o.disc(64 + dx, 46 + dy, 7, LOWER);
    o.color(0);
    o.disc(64 + dx, 46 + dy, 4, LOWER);
    o.color(1);
    for (const c of this.confeti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.y > 64) { c.y = rnd(-12, -2); c.x = rnd(0, 128); c.vy = rnd(22, 48); }
      o.box(c.x, c.y, c.w, c.h);
    }
  }

  drawDefeat(now, el) {
    const o = this.o;
    // olhos tristes com lagrimas
    const h = 26, oy = 4;
    const lx = 64 - gap / 2 - eyeW;
    const rx = 64 + gap / 2;
    const y = CY - h / 2 + oy;
    o.rbox(lx, y, eyeW, h, eyeR);
    o.rbox(rx, y, eyeW, h, eyeR);
    o.color(0);
    o.tri(lx - 1, y - 1, lx + eyeW, y - 1, lx - 1, y + 13);
    o.tri(rx - 1, y - 1, rx + eyeW, y - 1, rx + eyeW, y + 13);
    o.color(1);
    const e = el / 2;
    const t1 = Math.floor(e / 50) % 14;
    const t2 = (Math.floor(e / 50) + 7) % 14;
    const y1 = y + h - 8 + t1;
    const y2 = y + h - 8 + t2;
    if (y1 < 63) o.disc(lx + 5, y1, 2);
    if (y2 < 63) o.disc(rx + eyeW - 5, y2, 2);
    // chuva
    for (let i = 0; i < 8; i++) {
      const rxp = (i * 37 + 13) % 128;
      const ryp = (Math.floor(now / 8) + i * 23) % 70 - 6;
      o.line(rxp, ryp, rxp - 2, ryp + 5);
    }
  }
}

/** Desenha uma cara estatica num canvas (para a lista de caras). */
export function renderFace(canvas, expr) {
  const f = new FaceView(canvas, { fixed: expr });
  f.draw(1200, 0.033);
  return f;
}