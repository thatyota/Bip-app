// Ligacao Bluetooth (BLE) ao Cosmo - servico UART da Nordic (NUS)
import { BleClient } from '@capacitor-community/bluetooth-le';
import { Capacitor } from '@capacitor/core';
 
const SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'; // telemovel -> Cosmo (escrever)
const TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'; // Cosmo -> telemovel (notificacoes)
 
const enc = new TextEncoder();
const dec = new TextDecoder();
const toView = (s) => {
  const b = enc.encode(s);
  return new DataView(b.buffer, b.byteOffset, b.byteLength);
};
 
function store(k, v) {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch (e) { /* ignorar */ }
  return null;
}
 
function el(tag, css, text) {
  const e = document.createElement(tag);
  e.style.cssText = css;
  if (text) e.textContent = text;
  return e;
}
 
const BTN = 'display:block;width:100%;box-sizing:border-box;margin-top:10px;padding:14px 8px;'
  + 'font:inherit;font-size:12px;background:transparent;color:#fff;border:3px solid #fff;';
 
class CosmoLink {
  constructor() {
    this.state = 'off'; // off | scanning | connecting | on
    this.deviceId = null;
    this.initialized = false;
    this.userDisconnect = false;
    this.retries = 0;
    this.cancelPick = null; // definido enquanto a lista de Cosmos esta aberta
    this.onState = () => {};
    this.onMessage = () => {};
  }
 
  setState(s) {
    this.state = s;
    this.onState(s);
  }
 
  async init() {
    if (this.initialized) return;
    await BleClient.initialize();
    this.initialized = true;
    try {
      if (!(await BleClient.isEnabled())) await BleClient.requestEnable();
    } catch (e) { /* no browser nao existe */ }
  }
 
  /** Procura Cosmos e mostra uma lista so com os nomes. Devolve o deviceId escolhido. */
  async pickDevice() {
    // no browser (para testes) usa o seletor do proprio browser
    if (!Capacitor.isNativePlatform()) {
      const dev = await BleClient.requestDevice({ services: [SERVICE], optionalServices: [SERVICE] });
      return dev.deviceId;
    }
 
    const overlay = el('div', 'position:fixed;inset:0;z-index:1000;display:flex;align-items:center;'
      + 'justify-content:center;background:rgba(0,0,0,.85);');
    const box = el('div', 'width:80%;max-height:75%;overflow-y:auto;padding:18px;text-align:center;'
      + 'background:#0b0b1e;color:#fff;border:4px solid #fff;');
    const title = el('div', 'font-size:12px;line-height:1.8;', 'A PROCURAR...');
    const list = el('div', '');
    const cancel = el('button', BTN + 'opacity:.7;', 'CANCELAR');
    box.append(title, list, cancel);
    overlay.append(box);
    document.body.append(overlay);
 
    const found = new Map(); // deviceId -> botao
    let done;
    const choice = new Promise((resolve, reject) => {
      done = { resolve, reject };
    });
    this.cancelPick = () => done.reject(new Error('cancelled'));
    cancel.addEventListener('click', this.cancelPick);
 
    try {
      await BleClient.requestLEScan({ services: [SERVICE], allowDuplicates: true }, (r) => {
        const id = r.device.deviceId;
        const name = r.localName || r.device.name; // o nome anunciado agora, nao o antigo em cache
        let b = found.get(id);
        if (!b) {
          b = el('button', BTN);
          b.addEventListener('click', () => done.resolve(id));
          found.set(id, b);
          list.append(b);
          title.textContent = 'ESCOLHE O TEU COSMO';
        }
        const label = name || b.textContent || 'COSMO';
        if (b.textContent !== label) b.textContent = label;
      });
      return await choice;
    } finally {
      this.cancelPick = null;
      overlay.remove();
      try { await BleClient.stopLEScan(); } catch (e) { /* ignorar */ }
    }
  }
 
  /** Mostra a lista de Cosmos e liga ao escolhido. */
  async connectNew() {
    this.userDisconnect = false;
    try {
      await this.init();
      this.setState('scanning');
      const id = await this.pickDevice();
      await this.connectTo(id);
    } catch (e) {
      this.setState('off');
      throw e;
    }
  }
 
  /** Tenta voltar a ligar ao ultimo Cosmo, sem perguntar nada. */
  async autoConnect() {
    const id = store('cosmoDevice');
    if (!id || this.state !== 'off') return;
    this.userDisconnect = false;
    try {
      await this.init();
      await this.connectTo(id);
    } catch (e) {
      this.setState('off');
    }
  }
 
  async connectTo(id) {
    this.setState('connecting');
    await BleClient.connect(id, (d) => this.handleDisconnect(d), { timeout: 10000 });
    this.deviceId = id;
    await BleClient.startNotifications(id, SERVICE, TX, (v) => this.handleData(v));
    store('cosmoDevice', id);
    this.retries = 0;
    this.setState('on');
    await this.send('GET');
  }
 
  handleDisconnect() {
    this.deviceId = null;
    this.setState('off');
    if (!this.userDisconnect && this.retries < 3) {
      this.retries++;
      setTimeout(() => { if (this.state === 'off') this.autoConnect(); }, 2500);
    }
  }
 
  async disconnect() {
    this.userDisconnect = true;
    const id = this.deviceId;
    this.deviceId = null;
    if (id) {
      try { await BleClient.disconnect(id); } catch (e) { /* ignorar */ }
    }
    this.setState('off');
  }
 
  handleData(view) {
    const msg = dec.decode(view);
    const i = msg.indexOf(':');
    const cmd = i < 0 ? msg : msg.slice(0, i);
    const val = i < 0 ? '' : msg.slice(i + 1);
    this.onMessage(cmd, val);
  }
 
  get connected() {
    return this.state === 'on' && !!this.deviceId;
  }
 
  async send(cmd) {
    if (!this.connected) return;
    try {
      await BleClient.write(this.deviceId, SERVICE, RX, toView(cmd));
    } catch (e) { console.warn('BLE write falhou', cmd, e); }
  }
 
  /** Para mensagens frequentes (posicao da bola): sem esperar confirmacao. */
  async sendFast(cmd) {
    if (!this.connected) return;
    try {
      await BleClient.writeWithoutResponse(this.deviceId, SERVICE, RX, toView(cmd));
    } catch (e) { /* perde-se uma bola, nao faz mal */ }
  }
}
 
export const cosmo = new CosmoLink();
 