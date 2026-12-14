// Mini "u8g2" em JavaScript: um ecra 128x64 a 1 bit, desenhado pixel a pixel
// (sem anti-aliasing) para a cara do Cosmo ficar igual a do OLED a sério.

export const OW = 128;
export const OH = 64;

const ON = [0xe6, 0xfb, 0xff];
const OFF = [0x05, 0x06, 0x18];

// quadrantes (como o U8G2_DRAW_*)
export const UR = 1;
export const UL = 2;
export const LL = 4;
export const LR = 8;
export const UPPER = UR | UL;
export const LOWER = LL | LR;
export const ALL = 15;

export class Oled {
  constructor(canvas) {
    canvas.width = OW;
    canvas.height = OH;
    this.ctx = canvas.getContext('2d');
    this.img = this.ctx.createImageData(OW, OH);
    this.buf = new Uint8Array(OW * OH);
    this.c = 1;
  }

  clear() {
    this.buf.fill(0);
  }

  color(c) {
    this.c = c;
  }

  px(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= OW || y >= OH) return;
    this.buf[y * OW + x] = this.c;
  }

  hline(x, y, w) {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    if (y < 0 || y >= OH) return;
    for (let i = 0; i < w; i++) {
      const xx = x + i;
      if (xx >= 0 && xx < OW) this.buf[y * OW + xx] = this.c;
    }
  }

  box(x, y, w, h) {
    for (let j = 0; j < h; j++) this.hline(x, y + j, w);
  }

  rbox(x, y, w, h, r) {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    if (w < 1 || h < 1) return;
    r = Math.min(r, Math.floor(w / 2), Math.floor(h / 2));
    for (let j = 0; j < h; j++) {
      let inset = 0;
      if (r > 0 && (j < r || j >= h - r)) {
        const d = j < r ? r - j : j - (h - r) + 1;
        const dd = d - 0.5;
        inset = r - Math.round(Math.sqrt(Math.max(0, r * r - dd * dd)));
      }
      this.hline(x + inset, y + j, w - 2 * inset);
    }
  }

  disc(cx, cy, r, mask = ALL) {
    cx = Math.round(cx);
    cy = Math.round(cy);
    r = Math.round(r);
    if (r < 0) return;
    const lim = r * r + r * 0.5;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > lim) continue;
        let ok = false;
        if (dx >= 0 && dy <= 0 && mask & UR) ok = true;
        if (dx <= 0 && dy <= 0 && mask & UL) ok = true;
        if (dx <= 0 && dy >= 0 && mask & LL) ok = true;
        if (dx >= 0 && dy >= 0 && mask & LR) ok = true;
        if (ok) this.px(cx + dx, cy + dy);
      }
    }
  }

  tri(x0, y0, x1, y1, x2, y2) {
    x0 = Math.round(x0); y0 = Math.round(y0);
    x1 = Math.round(x1); y1 = Math.round(y1);
    x2 = Math.round(x2); y2 = Math.round(y2);
    const minx = Math.min(x0, x1, x2), maxx = Math.max(x0, x1, x2);
    const miny = Math.min(y0, y1, y2), maxy = Math.max(y0, y1, y2);
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (d === 0) {
      this.line(x0, y0, x1, y1);
      this.line(x1, y1, x2, y2);
      return;
    }
    const eps = 0.02;
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d;
        const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
        const c = 1 - a - b;
        if (a >= -eps && b >= -eps && c >= -eps) this.px(x, y);
      }
    }
  }

  line(x0, y0, x1, y1) {
    x0 = Math.round(x0); y0 = Math.round(y0);
    x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** linha com 3 pixels de espessura (como o thickLine do firmware) */
  thick(x0, y0, x1, y1) {
    this.line(x0, y0 - 1, x1, y1 - 1);
    this.line(x0, y0, x1, y1);
    this.line(x0, y0 + 1, x1, y1 + 1);
  }

  present() {
    const d = this.img.data;
    for (let i = 0; i < OW * OH; i++) {
      const c = this.buf[i] ? ON : OFF;
      d[i * 4] = c[0];
      d[i * 4 + 1] = c[1];
      d[i * 4 + 2] = c[2];
      d[i * 4 + 3] = 255;
    }
    this.ctx.putImageData(this.img, 0, 0);
  }
}
