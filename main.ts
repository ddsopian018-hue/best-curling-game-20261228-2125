// Broadcast Sheet v3 — hand-in entrypoint (Node 22+, standard library only).
// v3 hinge: TV-broadcast match presentation — end-by-end scorebug, shot
// clock, hammer bug, 3-rival ladder, called shots + ghost line, sweeping
// rhythm meter, per-end ice conditions, medals and coach callouts.
// The game is the static page under game/ (no build step, no network).
// Screenshots in screenshots/ are real headless-Chromium renders of
// game/index.html (?shot=play cover, ?shot=aim, ?shot=end).
// This program copies game/ and screenshots/ to the output directory and
// writes dossier.json with the kit's vendored buildDossier library, as
// the kit starter does. Outside the grader, MAKEFUN_OUTPUT_DIR stands in
// for /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// For a local playtest instead:  node main.ts --serve  (localhost:8080)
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
  }).listen(port, () => console.log(`Broadcast Sheet v3 at http://localhost:${port}`));
} else {
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log(`Broadcast Sheet v3: handed in game/, screenshots/ and dossier.json to ${out}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
