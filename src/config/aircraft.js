export const LIVERIES = {
  steel: { name: 'Air Superiority Grey', body: 0x6b7b8c, wing: 0x4b5563, accent: 0x38bdf8 },
  desert: { name: 'Desert Viper', body: 0xc2a878, wing: 0x8c7355, accent: 0xf59e0b },
  arctic: { name: 'Arctic White', body: 0xe2e8f0, wing: 0x94a3b8, accent: 0x2563eb },
  crimson: { name: 'Crimson Ace', body: 0x991b1b, wing: 0x450a0a, accent: 0xf87171 },
  emerald: { name: 'Emerald Strike', body: 0x166534, wing: 0x052e16, accent: 0x4ade80 },
  stealth: { name: 'Midnight Stealth', body: 0x1f2937, wing: 0x111827, accent: 0x38bdf8 }
};

// Every jet is unlocked from the start and balanced around a distinct playstyle.
export const AIRCRAFT = [
  { id: 'f_kestrel', name: 'Kestrel Mk.I', role: 'Agile Starter', maxSpeed: 235, accel: 48, turn: 2.05, hp: 110, ammo: 700, missiles: 4, shape: 'straight', desc: 'Crisp low-speed turning and easy recovery.' },
  { id: 'f_valkyrie', name: 'Valkyrie-7', role: 'Balanced Fighter', maxSpeed: 255, accel: 52, turn: 1.85, hp: 120, ammo: 650, missiles: 6, shape: 'swept', desc: 'Well-rounded dogfighter with steady speed and armor.' },
  { id: 'f_corsair', name: 'Corsair X', role: 'Heavy Bruiser', maxSpeed: 230, accel: 42, turn: 1.45, hp: 185, ammo: 950, missiles: 8, shape: 'twin', desc: 'Massive durability and ammo reserve for long brawls.' },
  { id: 'f_dart', name: 'Dart-21', role: 'Speed Interceptor', maxSpeed: 310, accel: 68, turn: 1.50, hp: 95, ammo: 450, missiles: 4, shape: 'delta', desc: 'Blistering top speed; hit fast and pull away.' },
  { id: 'f_talon', name: 'Talon-16', role: 'Turn Fighter', maxSpeed: 248, accel: 54, turn: 2.25, hp: 105, ammo: 600, missiles: 4, shape: 'canard', desc: 'Canards deliver razor-sharp turns in tight dogfights.' },
  { id: 'f_mirage', name: 'Mirage-V', role: 'High-Alt Striker', maxSpeed: 295, accel: 62, turn: 1.65, hp: 110, ammo: 500, missiles: 6, shape: 'delta_tall', desc: 'Fast climb and strong boom-and-zoom energy.' },
  { id: 'f_tempest', name: 'Tempest-18', role: 'Missile Carrier', maxSpeed: 240, accel: 46, turn: 1.55, hp: 155, ammo: 600, missiles: 12, shape: 'gunship', desc: 'Carries 12 missiles at the cost of lighter agility.' },
  { id: 'f_raptor', name: 'Raptor-X22', role: 'Energy Fighter', maxSpeed: 280, accel: 60, turn: 1.85, hp: 125, ammo: 550, missiles: 6, shape: 'stealth', desc: 'Excels at fast vertical loops and energy retention.' },
  { id: 'f_spectre', name: 'Spectre-47', role: 'Stunt Prototype', maxSpeed: 255, accel: 58, turn: 2.35, hp: 100, ammo: 550, missiles: 4, shape: 'forward', desc: 'Forward-swept wings for insane roll and pitch control.' },
  { id: 'f_aurora', name: 'Aurora-99', role: 'Long-Range Scout', maxSpeed: 300, accel: 65, turn: 1.60, hp: 115, ammo: 800, missiles: 6, shape: 'triwing', desc: 'Huge cannon capacity and effortless cruise speed.' }
];
