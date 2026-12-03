// The four cars — distinct silhouettes, colours and handling. Bigger on screen
// in v3 (length ~46 units) with a sharp shadow and a gold ring on the player.
export const CARS = [
  { id: 'garuda', name: 'Garuda GT', color: '#ffcf3f', dark: '#c78d00', accel: 400, topSpeed: 480, grip: 1.06, drift: 0.55, brake: 620, desc: 'Balanced GT — quick everywhere' },
  { id: 'komodo', name: 'Komodo K1', color: '#2fd67a', dark: '#0d7a3c', accel: 440, topSpeed: 445, grip: 1.14, drift: 0.35, brake: 680, desc: 'Grippy — corners like it is on rails' },
  { id: 'banteng', name: 'Banteng Buggy', color: '#ff5a3c', dark: '#a11e08', accel: 375, topSpeed: 505, grip: 0.94, drift: 0.95, brake: 560, desc: 'Loose tail — drift king, fastest top end' },
  { id: 'merapi', name: 'Merapi M2', color: '#4fb3ff', dark: '#0e5fa8', accel: 420, topSpeed: 465, grip: 1.0, drift: 0.7, brake: 640, desc: 'All-rounder with a lava-proof nerve' },
];
export function carById(id) { return CARS.find((c) => c.id === id) || CARS[0]; }
