const KEY = 'skybreak_profile_v1';

const DEFAULT_PROFILE = {
  callsign: 'Pilot',
  xp: 0,
  credits: 500,
  level: 1,
  wins: 0,
  kills: 0,
  deaths: 0,
  matches: 0,
  selectedAircraft: 'f_kestrel',
  selectedLivery: 'steel',
  history: []
};

export class Progression {
  constructor() {
    const saved = localStorage.getItem(KEY);
    this.data = saved ? { ...DEFAULT_PROFILE, ...JSON.parse(saved) } : { ...DEFAULT_PROFILE };
  }

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.data));
  }

  addMatchResult({ won, kills, deaths, mode, aircraft }) {
    const xpGain = 120 + kills * 75 + (won ? 200 : 50);
    const creditGain = 100 + kills * 60 + (won ? 180 : 40);
    this.data.xp += xpGain;
    this.data.credits += creditGain;
    this.data.kills += kills;
    this.data.deaths += deaths;
    this.data.matches += 1;
    if (won) this.data.wins += 1;
    this.data.level = 1 + Math.floor(this.data.xp / 500);
    this.data.history.unshift({
      date: new Date().toLocaleDateString(),
      mode, aircraft, kills, deaths, won, xpGain
    });
    this.data.history = this.data.history.slice(0, 12);
    this.save();
    return { xpGain, creditGain, level: this.data.level };
  }
}
