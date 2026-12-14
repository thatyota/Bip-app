// Ligacao Bluetooth (BLE) ao Cosmo - servico UART da Nordic (NUS)
import { BleClient } from '@capacitor-community/bluetooth-le';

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

class CosmoLink {
  constructor() {
    this.state = 'off'; // off | scanning | connecting | on
    this.deviceId = null;
    this.initialized = false;
    this.userDisconnect = false;
    this.retries = 0;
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

  /** Abre o seletor de dispositivos e liga. */
  async connectNew() {
    this.userDisconnect = false;
    try {
      await this.init();
      this.setState('scanning');
      const dev = await BleClient.requestDevice({
        services: [SERVICE],
        optionalServices: [SERVICE],
      });
      await this.connectTo(dev.deviceId);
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
