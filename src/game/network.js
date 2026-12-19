import { MULTIPLAYER_SERVER_URL } from '../config/server.js';

function toHttpBase(url) {
  return String(url || '')
    .trim()
    .replace(/^wss:\/\//i, 'https://')
    .replace(/^ws:\/\//i, 'http://')
    .replace(/\/+$/, '');
}

function toWsBase(url) {
  return String(url || '')
    .trim()
    .replace(/^https:\/\//i, 'wss://')
    .replace(/^http:\/\//i, 'ws://')
    .replace(/\/+$/, '');
}

export class NetworkClient {
  constructor({ onStatus, onWelcome, onMessage, onDisconnect } = {}) {
    this.onStatus = onStatus;
    this.onWelcome = onWelcome;
    this.onMessage = onMessage;
    this.onDisconnect = onDisconnect;
    this.ws = null;
    this.connected = false;
    this.playerId = null;
  }

  static async findRoom(region = 'NA', mode = 'public', size = 1) {
    const httpBase = toHttpBase(MULTIPLAYER_SERVER_URL);
    const url = new URL(`${httpBase}/find`);
    url.searchParams.set('region', region);
    url.searchParams.set('mode', mode);
    url.searchParams.set('size', String(Math.max(1, size)));

    const res = await fetch(url.toString(), { method: 'GET' });
    if (!res.ok) throw new Error(`Matchmaking failed (${res.status})`);
    return res.json();
  }

  connect({
    baseUrl = MULTIPLAYER_SERVER_URL,
    kind = 'online',
    region = 'NA',
    room = '',
    mode = 'public',
    name = 'Pilot',
    team = '',
    aircraft = ''
  } = {}) {
    this.disconnect();

    const wsBase = toWsBase(baseUrl);
    const url = new URL(`${wsBase}/ws`);
    url.searchParams.set('kind', kind);
    url.searchParams.set('region', region);
    url.searchParams.set('room', room);
    url.searchParams.set('mode', mode);
    url.searchParams.set('name', name);
    if (team) url.searchParams.set('team', team);
    if (aircraft) url.searchParams.set('aircraft', aircraft);

    this.onStatus?.(kind === 'party' ? 'Connecting to party lobby...' : 'Connecting to match...');

    const ws = new WebSocket(url.toString());
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.onStatus?.('Connected');
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === 'welcome') {
        this.playerId = msg.id;
        this.onWelcome?.(msg);
        return;
      }
      this.onMessage?.(msg);
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.onStatus?.('Connection error');
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.connected = false;
      this.playerId = null;
      this.onDisconnect?.();
    };
  }

  sendState(pos, quat, hp, alive) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({
      type: 'state',
      p: [Math.round(pos.x * 100) / 100, Math.round(pos.y * 100) / 100, Math.round(pos.z * 100) / 100],
      q: [
        Math.round(quat.x * 10000) / 10000,
        Math.round(quat.y * 10000) / 10000,
        Math.round(quat.z * 10000) / 10000,
        Math.round(quat.w * 10000) / 10000
      ],
      hp: Math.round(hp),
      alive: Boolean(alive)
    }));
  }

  sendEvent(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(payload));
  }

  disconnect() {
    const old = this.ws;
    this.ws = null;
    this.connected = false;
    this.playerId = null;
    if (old) {
      try { old.close(); } catch {}
    }
  }
}
