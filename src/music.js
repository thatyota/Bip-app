// Musica: le o que esta a tocar no Spotify / outro reprodutor (Android) e
// manda titulo, artista e album para o Cosmo mostrar no OLED.
// Protocolo BLE (cada mensagem com no max. 20 bytes):
//   MT:<pedaco>  titulo  (o primeiro MT: vazio limpa a linha antiga)
//   MA:<pedaco>  artista
//   ML:<pedaco>  album
//   MUSICEND     fim -> o Cosmo muda para o ecra da faixa
//   MUSICOFF     nada esta a tocar -> volta a cara normal
import { registerPlugin, Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { cosmo } from './ble.js';

const MusicInfo = registerPlugin('MusicInfo');

const enc = new TextEncoder();
const dec = new TextDecoder();
let lastSig = '';
let timer = 0;
let started = false;
let listener = null;

// parte um texto em pedacos de ate 17 BYTES sem cortar um acento ao meio
function chunks(text) {
  const bytes = enc.encode(text || '');
  const out = [];
  let i = 0;
  while (i < bytes.length) {
    let end = Math.min(i + 17, bytes.length);
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end++;
    out.push(bytes.slice(i, end));
    i = end;
  }
  return out;
}

async function sendPart(tag, text) {
  const parts = chunks(text);
  await cosmo.send(tag + ':');               // limpa a linha antiga no Cosmo
  for (const p of parts) {
    await cosmo.send(tag + ':' + dec.decode(p));
  }
}

async function sendTrack(info) {
  const sig = [info.title, info.artist, info.album].join('|');
  if (sig === lastSig) return;
  lastSig = sig;
  await sendPart('MT', info.title);
  await sendPart('MA', info.artist);
  await sendPart('ML', info.album);
  await cosmo.send('MUSICEND');
}

function renderLine(ev) {
  const el = document.getElementById('musicLine');
  if (!el) return;
  if (ev && ev.playing && ev.title) {
    el.textContent = '♪ ' + ev.title + (ev.artist ? ' — ' + ev.artist : '');
    el.classList.add('on');
  } else {
    el.classList.remove('on');
  }
}

function onMusic(ev) {
  renderLine(ev);
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!cosmo.connected) return;
    if (ev && ev.playing && ev.title) await sendTrack(ev);
    else { lastSig = ''; await cosmo.send('MUSICOFF'); }
  }, 400);
}

async function tryStart() {
  if (started) return;
  try {
    await MusicInfo.start();                 // sem permissao rejeita com "PERMISSAO"
    started = true;
    if (!listener) listener = await MusicInfo.addListener('musicChange', onMusic);
  } catch (e) {
    // o plugin ja abriu as definicoes; tryStart corre outra vez ao voltar (resume)
  }
}

/** Chama isto quando o BLE liga. Na primeira vez o Android pede
 *  "acesso as notificacoes" — aceita para o Cosmo saber o que toca. */
export function startMusicWatch() {
  if (!Capacitor.isNativePlatform()) return; // so no Android (Capacitor)
  tryStart();
  App.addListener('resume', tryStart);       // retenta ao voltar das definicoes
}