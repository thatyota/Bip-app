import data from './sprites.json';

const { palette, sprites } = data;

/** Desenha um sprite (grelha de caracteres) num canvas com 1 pixel por celula. */
export function drawSprite(canvas, name) {
  const rows = sprites[name];
  if (!rows) return;
  const h = rows.length;
  const w = rows[0].length;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

/** Procura <canvas data-spr="nome" data-scale="3"> e desenha o sprite. */
export function renderSprites(root = document) {
  root.querySelectorAll('canvas[data-spr]').forEach((c) => {
    drawSprite(c, c.dataset.spr);
    const scale = Number(c.dataset.scale || 2);
    c.style.width = c.width * scale + 'px';
    c.style.height = c.height * scale + 'px';
  });
}

export { sprites };
