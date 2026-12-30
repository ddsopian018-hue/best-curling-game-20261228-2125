// Hammer House — hand-in entrypoint (Node 22, standard library only).
// Screenshots in screenshots/ are real headless-Chrome renders of game/index.html
// (?shot=play is the cover: sweeping draw, both teams in the house, hammer shown).
// The game is the static page under game/ (no build step, no network).
// This program copies game/ and screenshots/ to the output directory and
// writes dossier.json with the kit's vendored buildDossier library, exactly
// as the kit starter does. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// For a local playtest instead:  node main.ts --serve   (http://localhost:8080)
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

if (process.argv.includes('--serve')) {
  const page = readFileSync(join(here, 'game', 'index.html'), 'utf8');
  const port = Number(process.env.PORT || 8080);
  createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(page);
  }).listen(port, () => console.log(`Hammer House at http://localhost:${port}`));
} else {
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  // The scorer's own caps, as in the kit starter: only text_max_bytes shapes
  // the dossier bytes; the rest refuse an entry the scorer would refuse.
  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log(`Hammer House: handed in game/, screenshots/ and dossier.json to ${out}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
