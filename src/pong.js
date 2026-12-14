// Pong contra o Cosmo (retro, desenhado em baixa resolucao e ampliado)
const W = 96;
const H = 128;
const PH = 24; // altura das raquetes
const PWID = 3;
const WIN = 3;
const PL_X = 4;
const CO_X = W - 4 - PWID;

const rnd = (a, b) => a + Math.random() * (b - a);

export function createPong({ canvas, msgEl, scoreP, scoreC, cosmo, getName, onFinish, onNote }) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  let running = false;
  let raf = 0;
  let timers = [];
  let phase = 'idle'; // countdown | play | goal | over
  let lastTs = 0;
  let sp = 0, sc = 0;
  let playerY = H / 2 - PH / 2;
  let cosmoY = H / 2 - PH / 2;
  let cosmoTarget = H / 2; // centro pedido pelo Cosmo (BLE)
  let ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
  let lastBallSent = 0;
  let aiErr = 0, aiNextPick = 0;
  let useDevice = false;

  const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const msg = (t) => { msgEl.textContent = t; };

  function updateScore() {
    scoreP.textContent = 'TU ' + sp;
    scoreC.textContent = (getName() || 'COSMO').toUpperCase().slice(0, 8) + ' ' + sc;
  }

  function serve(dir) {
    ball.x = W / 2;
    ball.y = H / 2;
    ball.vx = dir * 62;
    ball.vy = rnd(-40, 40);
    playerY = H / 2 - PH / 2;
  }

  function setPlayer(clientY) {
    const r = canvas.getBoundingClientRect();
    const y = ((clientY - r.top) * H) / r.height;
    playerY = Math.max(0, Math.min(H - PH, y - PH / 2));
  }

  const onPointer = (e) => { e.preventDefault(); setPlayer(e.clientY); };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture?.(e.pointerId); onPointer(e); });
  canvas.addEventListener('pointermove', onPointer);

  function start() {
    stop();
    running = true;
    sp = 0; sc = 0;
    updateScore();
    useDevice = cosmo.connected;
    onNote(useDevice ? '' : 'COSMO DESLIGADO: JOGAS CONTRA A IA DO TELEMÓVEL');
    if (useDevice) cosmo.send('START');
    phase = 'countdown';
    cosmoTarget = H / 2;
    cosmoY = H / 2 - PH / 2;
    ball.vx = 0; ball.vy = 0; ball.x = W / 2; ball.y = H / 2;
    msg('3');
    later(() => msg('2'), 700);
    later(() => msg('1'), 1400);
    later(() => { msg(''); serve(1); phase = 'play'; lastTs = performance.now(); }, 2100);
    lastTs = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    clearTimers();
    msg('');
    phase = 'idle';
  }

  function quit() {
    if (running && useDevice) cosmo.send('END');
    stop();
  }

  /** Posicao da raquete do Cosmo vinda do firmware (0..64, topo da raquete). */
  function setDevicePaddle(top64) {
    cosmoTarget = ((top64 + 7) / 64) * H; // centro, em coordenadas do jogo
  }

  function goal(who) {
    if (who === 'player') sp++; else sc++;
    updateScore();
    if (sp >= WIN || sc >= WIN) {
      phase = 'over';
      const cosmoWon = sc > sp;
      if (cosmo.connected) cosmo.send(cosmoWon ? 'END:1' : 'END:0');
      msg(cosmoWon ? (getName() || 'COSMO').toUpperCase().slice(0, 8) + ' GANHOU!' : 'GANHASTE!');
      later(() => { stop(); onFinish(cosmoWon ? 'cosmo' : 'player'); }, 1500);
      return;
    }
    phase = 'goal';
    msg(who === 'player' ? 'GOLO!' : 'OPS!');
    later(() => {
      msg('');
      serve(who === 'player' ? -1 : 1);
      phase = 'play';
      lastTs = performance.now();
    }, 900);
  }

  function updateCosmo(dt, now) {
    if (useDevice && cosmo.connected) {
      // suaviza as posicoes que chegam por Bluetooth (~16 por segundo)
      const want = cosmoTarget - PH / 2;
      cosmoY += (want - cosmoY) * Math.min(1, dt * 16);
    } else {
      // IA local, parecida com a do firmware (de vez em quando "erra")
      if (now >= aiNextPick) {
        aiErr = Math.random() < 0.3 ? rnd(-28, 28) : 0;
        aiNextPick = now + rnd(900, 2200);
      }
      const want = ball.vx > 0 ? ball.y - PH / 2 + aiErr : H / 2 - PH / 2;
      const step = 200 * dt;
      cosmoY += Math.max(-step, Math.min(step, want - cosmoY));
    }
    cosmoY = Math.max(0, Math.min(H - PH, cosmoY));
  }

  function physics(dt, now) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.y < 2) { ball.y = 2; ball.vy = Math.abs(ball.vy); }
    if (ball.y > H - 2) { ball.y = H - 2; ball.vy = -Math.abs(ball.vy); }

    // raquete do jogador
    if (ball.vx < 0 && ball.x <= PL_X + PWID + 2 && ball.x >= PL_X - 2 &&
        ball.y >= playerY - 2 && ball.y <= playerY + PH + 2) {
      ball.x = PL_X + PWID + 3;
      ball.vx = Math.min(Math.abs(ball.vx) * 1.06, 150);
      ball.vy += ((ball.y - (playerY + PH / 2)) / (PH / 2)) * 40;
      ball.vy = Math.max(-110, Math.min(110, ball.vy));
    }
    // raquete do Cosmo
    if (ball.vx > 0 && ball.x >= CO_X - 2 && ball.x <= CO_X + PWID + 2 &&
        ball.y >= cosmoY - 2 && ball.y <= cosmoY + PH + 2) {
      ball.x = CO_X - 3;
      ball.vx = -Math.min(Math.abs(ball.vx) * 1.06, 150);
      ball.vy += ((ball.y - (cosmoY + PH / 2)) / (PH / 2)) * 40;
      ball.vy = Math.max(-110, Math.min(110, ball.vy));
    }

    if (ball.x < -4) { goal('cosmo'); return; }
    if (ball.x > W + 4) { goal('player'); return; }

    // diz ao Cosmo onde esta a bola (0..64, a altura do ecra dele)
    if (useDevice && cosmo.connected && now - lastBallSent > 70) {
      cosmo.sendFast('BALL:' + Math.round((ball.y / H) * 64));
      lastBallSent = now;
    }
  }

  function draw() {
    ctx.fillStyle = '#06061c';
    ctx.fillRect(0, 0, W, H);
    // linha do meio
    ctx.fillStyle = '#2a2a5a';
    for (let y = 2; y < H; y += 8) ctx.fillRect(W / 2 - 1, y, 2, 4);
    // raquetes
    ctx.fillStyle = '#3ddcff';
    ctx.fillRect(PL_X, Math.round(playerY), PWID, PH);
    ctx.fillStyle = '#ff4d8d';
    ctx.fillRect(CO_X, Math.round(cosmoY), PWID, PH);
    // bola
    if (phase === 'play' || phase === 'countdown') {
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(Math.round(ball.x) - 1, Math.round(ball.y) - 1, 3, 3);
    }
  }

  function loop(ts) {
    if (!running) return;
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    updateCosmo(dt, ts);
    if (phase === 'play') physics(dt, ts);
    draw();
    raf = requestAnimationFrame(loop);
  }

  return { start, quit, stop, setDevicePaddle, get active() { return running; } };
}
