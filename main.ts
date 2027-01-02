// Aurora Sheet Curling — make.fun entry hand-in program (Node 22, standard library only).
// The game: campaign ladder of six rival skips, changing ice every end,
// broadcast house cam + scorebug, glowing shot tracer with ghost rest,
// solo Button Challenge accuracy mode, replay ghost, arena crowd.
//
// The game itself is the static site under game/ (open game/index.html in a desktop
// browser; it plays offline with keyboard and mouse). This program is what the grader
// runs: it copies game/ and screenshots/ beside this file into the output directory
// (/output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere) and writes dossier.json there
// with buildDossier from the vendored make.fun library, under the scorer's caps:
// at most 4 screenshots of 256 KiB, at most 993 entries and 48 MiB under game/, and
// a 160 KiB cap on the dossier's source text.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written to', out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written:', err.message);
  process.exitCode = 1;
}
