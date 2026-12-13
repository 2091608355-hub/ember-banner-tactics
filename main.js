// Ember Banner — entrypoint for the make.fun turn-based tactics bounty.
// Copies the playable game and its screenshots into the output directory and
// writes the dossier the scorer checks, using the vendored make.fun library.
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Fail loudly rather than hand in a broken entry: the page, its script and
// stylesheet, and 3-4 screenshots must all be present before anything copies.
for (const rel of ['game/index.html', 'game/game.js', 'game/style.css']) {
  if (!existsSync(join(here, rel))) throw new Error('missing ' + rel);
}
const shots = readdirSync(join(here, 'screenshots'))
  .filter((name) => /\.(png|jpe?g)$/i.test(name))
  .sort();
if (shots.length < 3 || shots.length > 4) {
  throw new Error('expected 3-4 screenshots, found ' + shots.length);
}
for (const name of shots) {
  const size = statSync(join(here, 'screenshots', name)).size;
  if (size > 262144) throw new Error('screenshot ' + name + ' is ' + size + ' bytes, over the 262144 cap');
}
const page = statSync(join(here, 'game/index.html')).size;
if (page > 1024 * 1024) throw new Error('game/index.html is over the 1 MiB cap');

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log('Ember Banner: game, screenshots and dossier written to ' + out);
