export class NetworkClient {
  constructor({ onStatus, onWelcome, onMessage, onDisconnect }) {
    this.onStatus = onStatus;
    this.onWelcome = onWelcome;
    this.onMessage = onMessage;
    this.onDisconnect = onDisconnect;
    this.ws = null;
    this.connected = false;
    this.playerId = null;
    this.room = null;
    this.region = 'EU';
    this.mode = 'standard';
  }

  connect({ baseUrl, region, room, mode = 'standard', name, team = 'blue', aircraft }) {
    this.disconnect();
    this.region = region;
    this.room = room;
    this.mode = mode;

    const params = new URLSearchParams({
      region,
      room,
      mode,
      name,
      team,
      aircraft
    });
    const wsUrl = `${baseUrl}/ws?${params.toString()}`;
    this.onStatus?.(`Connecting to ${region} / ${room}...`);

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.onStatus?.(`Connected to ${room}`);
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'welcome') {
          this.playerId = msg.id;
          this.room = msg.room || room;
          this.onWelcome?.(msg);
        } else {
          this.onMessage?.(msg);
        }
      } catch {}
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.onStatus?.('Connection error — check room code or retry');
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.connected = false;
      this.ws = null;
      this.onDisconnect?.();
    };
  }

  send(data) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try { this.ws.send(JSON.stringify(data)); } catch {}
  }

  sendEvent(data) {
    this.send(data);
  }

  sendState(pos, quat, hp, alive = true, shield = false) {
    this.send({
      type: 'state',
      p: [pos.x, pos.y, pos.z],
      q: [quat.x, quat.y, quat.z, quat.w],
      hp,
      alive,
      shield
    });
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
