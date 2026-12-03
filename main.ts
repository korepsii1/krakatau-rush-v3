// Entry point for the make.fun scorer: copies game/ + screenshots/ into
// /output and writes dossier.json via the vendored makefun-game.ts.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const botDir = process.env.MAKEFUN_BOT_DIR ?? dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(out, { recursive: true });
cpSync(join(botDir, 'game'), `${out}/game`, { recursive: true });
cpSync(join(botDir, 'screenshots'), `${out}/screenshots`, { recursive: true });
writeFileSync(`${out}/dossier.json`, buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
}));
console.log('dossier written to /output/dossier.json');
