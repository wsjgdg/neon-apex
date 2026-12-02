// Hands the entry in: copies game/ and screenshots/ beside this file into the output directory
// and writes dossier.json, the bundle of source text and screenshots the judge reads. The caps
// are the scorer's own, so a local run refuses an entry the site would refuse.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(here, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);
  // The caps are enforced inside buildDossier; this line just says what went in.
  console.log(`dossier.json written: ${Buffer.byteLength(dossier).toLocaleString('en-US')} bytes`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`main.ts: no dossier.json written — ${error.message}`);
  console.error('  the entry was copied to the output directory unchanged; fix the files and run again.');
  process.exitCode = 1;
}
