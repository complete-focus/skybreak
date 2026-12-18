export class NetworkClient {
  constructor(handlers) {
    this.ws = null;
    this.handlers = handlers;
    this.playerId = null;
    this.connected = false;
  }

  connect(serverUrl, roomCode, name, team, aircraftId) {
    const cleanUrl = serverUrl.replace(/\/$/, '');
    const room = (roomCode || 'PUBLIC').toUpperCase();
    const url = `${cleanUrl}/ws?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}&team=${encodeURIComponent(team)}&aircraft=${encodeURIComponent(aircraftId)}`;
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      this.connected = true;
      this.handlers.onStatus?.(`Connected to room ${room}`);
    };

    this.ws.onmessage = (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.type === 'welcome') {
        this.playerId = msg.id;
        this.handlers.onWelcome?.(msg);
      } else {
        this.handlers.onMessage?.(msg);
      }
    };

    this.ws.onerror = () => {
      this.handlers.onStatus?.('Connection error — check Worker URL.');
    };

    this.ws.onclose = () => {
      this.connected = false;
      this.handlers.onDisconnect?.();
    };
  }

  sendState(pos, quat, hp) {
    if (!this.connected || this.ws.readyState !== 1) return;
    this.ws.send(JSON.stringify({
      type: 'state',
      p: [pos.x, pos.y, pos.z],
      q: [quat.x, quat.y, quat.z, quat.w],
      hp
    }));
  }

  sendEvent(payload) {
    if (!this.connected || this.ws.readyState !== 1) return;
    this.ws.send(JSON.stringify(payload));
  }

  disconnect() {
    if (this.ws) this.ws.close();
    this.ws = null;
    this.connected = false;
  }
}
