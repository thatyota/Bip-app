// Lembrete de agua: botao "BEBI AGUA", notificacao ao fim de 1h e sincronizacao com o Cosmo
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { cosmo } from './ble.js';
import { FOODS } from './foods.js';

const HOUR = 60 * 60 * 1000;
const NOTIF_ID = 1001;
const KEY = 'lastDrink';

const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* ignorar */ } };

let lastDrink = Number(read(KEY)) || Date.now();
write(KEY, lastDrink);

const isThirsty = () => Date.now() - lastDrink >= HOUR;

/** Diz ao Cosmo ha quantos minutos bebeste. */
export function syncWater() {
  const mins = Math.max(0, Math.min(1440, Math.floor((Date.now() - lastDrink) / 60000)));
  cosmo.send('WATER:' + mins);
}

/** Agenda a notificacao no telemovel (funciona sem o Cosmo ligado). */
async function schedule(toast) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') { toast('ATIVA AS NOTIFICAÇÕES PARA O LEMBRETE'); return; }
    const at = lastDrink + HOUR;
    if (at <= Date.now()) return; // ja passou: nao repetir o aviso
    await LocalNotifications.cancel({ notifications: [{ id: NOTIF_ID }] });
    const name = read('name') || 'Cosmo';
    await LocalNotifications.schedule({
      notifications: [{
        id: NOTIF_ID,
        title: name + ' está triste 😢',
        body: 'Não bebes água há 1 hora! Isso deixa o ' + name + ' triste.',
        schedule: { at: new Date(at), allowWhileIdle: true },
      }],
    });
  } catch (e) {
    console.warn('Notificação falhou', e);
  }
}

export function startWater({ toast, onThirsty }) {
  // o botao fica ao lado do NOME
  const nameBtn = document.getElementById('btnName');
  const btn = document.createElement('button');
  btn.className = 'btn b-cyan';
  btn.id = 'btnWater';
  btn.innerHTML = '<img class="px ico" alt=""><span></span>';
  btn.querySelector('img').src = FOODS[0].src; // agua
  nameBtn.classList.remove('wide');
  nameBtn.parentElement.appendChild(btn);

  const refresh = () => {
    const t = isThirsty();
    btn.querySelector('span').textContent = t ? 'BEBE ÁGUA!' : 'BEBI ÁGUA';
    onThirsty(t);
  };

  btn.addEventListener('click', () => {
    lastDrink = Date.now();
    write(KEY, lastDrink);
    syncWater();
    refresh();
    toast('BOA! VOLTO A AVISAR DAQUI A 1 HORA');
    schedule(toast);
  });

  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(refresh, 15000);
  refresh();
  schedule(toast);
}