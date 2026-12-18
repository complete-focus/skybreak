export const LIVERIES = {
  steel: { name: 'Air Superiority Grey', body: 0x6b7b8c, wing: 0x4b5563, accent: 0x38bdf8 },
  desert: { name: 'Desert Camo', body: 0xb89f7d, wing: 0x8c7355, accent: 0xf59e0b },
  arctic: { name: 'Arctic White', body: 0xdbeafe, wing: 0x93c5fd, accent: 0x1e3a8a },
  crimson: { name: 'Red Squadron', body: 0x7f1d1d, wing: 0x450a0a, accent: 0xf87171 },
  stealth: { name: 'Midnight Stealth', body: 0x1f2937, wing: 0x111827, accent: 0x10b981 }
};

export const AIRCRAFT = [
  { id: 'f_kestrel', name: 'Kestrel Mk.I', category: 'Early Jet', unlockLevel: 1, maxSpeed: 210, accel: 38, turn: 1.45, stability: 1.2, power: 72, hp: 100, ammo: 600, missiles: 2, rating: 60, shape: 'straight' },
  { id: 'f_valkyrie', name: 'Valkyrie-7', category: 'Cold War Fighter', unlockLevel: 1, maxSpeed: 245, accel: 46, turn: 1.6, stability: 1.1, power: 80, hp: 110, ammo: 650, missiles: 4, rating: 72, shape: 'swept' },
  { id: 'f_corsair', name: 'Corsair X', category: 'Heavy Fighter', unlockLevel: 2, maxSpeed: 230, accel: 40, turn: 1.25, stability: 1.5, power: 85, hp: 150, ammo: 800, missiles: 6, rating: 76, shape: 'twin' },
  { id: 'f_dart', name: 'Dart-21', category: 'Interceptor', unlockLevel: 3, maxSpeed: 295, accel: 62, turn: 1.35, stability: 1.0, power: 92, hp: 95, ammo: 450, missiles: 4, rating: 80, shape: 'delta' },
  { id: 'f_talon', name: 'Talon-16', category: 'Modern Multirole', unlockLevel: 4, maxSpeed: 270, accel: 56, turn: 1.9, stability: 1.35, power: 90, hp: 120, ammo: 600, missiles: 6, rating: 86, shape: 'swept' },
  { id: 'f_mirage', name: 'Mirage-V', category: 'Interceptor', unlockLevel: 5, maxSpeed: 305, accel: 64, turn: 1.75, stability: 1.25, power: 94, hp: 115, ammo: 500, missiles: 6, rating: 88, shape: 'delta' },
  { id: 'f_tempest', name: 'Tempest-18', category: 'Heavy Fighter', unlockLevel: 6, maxSpeed: 265, accel: 54, turn: 1.65, stability: 1.6, power: 95, hp: 165, ammo: 850, missiles: 8, rating: 90, shape: 'twin' },
  { id: 'f_raptor', name: 'Raptor-X22', category: 'Modern Multirole', unlockLevel: 7, maxSpeed: 315, accel: 70, turn: 2.05, stability: 1.5, power: 98, hp: 145, ammo: 700, missiles: 8, rating: 94, shape: 'stealth' },
  { id: 'f_spectre', name: 'Spectre-47', category: 'Experimental', unlockLevel: 9, maxSpeed: 330, accel: 76, turn: 2.25, stability: 1.4, power: 100, hp: 135, ammo: 750, missiles: 10, rating: 97, shape: 'forward' },
  { id: 'f_aurora', name: 'Aurora-99', category: 'Experimental', unlockLevel: 10, maxSpeed: 360, accel: 84, turn: 2.35, stability: 1.7, power: 105, hp: 180, ammo: 900, missiles: 12, rating: 100, shape: 'stealth' }
];
