// Automatically uses the same domain the game is hosted on (Option 1: Worker + Static Assets)
const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
export const MULTIPLAYER_SERVER_URL = `${protocol}//${window.location.host}`;

export const MAX_PLAYERS_PER_ROOM = 12;
