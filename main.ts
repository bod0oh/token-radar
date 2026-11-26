/**
 * Token Radar Entrypoint (Node 22)
 * Reads a sealed token snapshot, scores it with the radar-2 model from lib/model.ts,
 * validates against the gate, and packages the dashboard, board, data, and dossier.
 * Local run form: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

function main() {
  let inputArg = '/input';
  let outputArg = process.env.MAKEFUN_OUTPUT_DIR || '/output';

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--input' && i + 1 < process.argv.length) {
      inputArg = process.argv[++i];
    } else if (arg === '--output' && i + 1 < process.argv.length) {
      outputArg = process.argv[++i];
    }
  }

  const snapshotPath = inputArg.endsWith('.json') ? inputArg : path.join(inputArg, 'snapshot.json');

  if (!fs.existsSync(snapshotPath)) {
    console.error(`token radar: no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`);
    process.exit(2);
  }

  const text = fs.readFileSync(snapshotPath, 'utf8');
  const snapshot = parseSnapshot(text);

  if (snapshot.protocols.length === 0) {
    console.error('token radar: snapshot contains zero protocols; cannot score an empty snapshot');
    process.exit(1);
  }

  const { board, radar } = buildRadar(snapshot);

  const issue = boardIssue(board, snapshot);
  if (issue !== null) {
    console.error(`token radar: the model wrote a board the gate refuses: ${issue}`);
    process.exit(1);
  }

  fs.mkdirSync(outputArg, { recursive: true });
  fs.writeFileSync(path.join(outputArg, 'board.json'), JSON.stringify({ rows: board }) + '\n', 'utf8');
  fs.writeFileSync(path.join(outputArg, 'data.js'), dataScript(radar), 'utf8');

  const dashboardSrc = path.join(process.cwd(), 'dashboard');
  const dashboardDest = path.join(outputArg, 'dashboard');
  fs.mkdirSync(dashboardDest, { recursive: true });
  if (fs.existsSync(dashboardSrc)) {
    const entries = fs.readdirSync(dashboardSrc, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && !entry.name.startsWith('.')) {
        fs.copyFileSync(path.join(dashboardSrc, entry.name), path.join(dashboardDest, entry.name));
      }
    }
  }

  const screenshotsSrc = path.join(process.cwd(), 'screenshots');
  const screenshotsDest = path.join(outputArg, 'screenshots');
  fs.mkdirSync(screenshotsDest, { recursive: true });
  const screenshotNames: string[] = [];
  if (fs.existsSync(screenshotsSrc)) {
    const entries = fs.readdirSync(screenshotsSrc, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && !entry.name.startsWith('.')) {
        screenshotNames.push(entry.name);
      }
    }
  }

  if (screenshotNames.length < 3) {
    console.error(`token radar: screenshots/ holds ${screenshotNames.length} image(s): hand in 3, the board, a detail view and a filtered view`);
    process.exit(1);
  }

  const nameRegex = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
  for (const name of screenshotNames) {
    if (!nameRegex.test(name)) {
      console.error(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
      process.exit(1);
    }
    fs.copyFileSync(path.join(screenshotsSrc, name), path.join(screenshotsDest, name));
  }
  const S = screenshotNames.length;

  fs.writeFileSync(path.join(outputArg, 'dossier.json'), buildDossier(outputArg, {
    text_max_bytes: 65_536,
    screenshots: { max: 4, max_bytes: 524_288 },
    dashboard: { max_files: 400, max_bytes: 4_194_304 }
  }), 'utf8');

  const N = snapshot.protocols.length;
  const W = snapshot.watchlist.length;
  const B = board.length;
  const E = radar.early_size;
  const L = radar.live_size;

  console.log(`token radar: ${N} protocols, ${W} on the watchlist, ${B} rows scored (${E} early, ${L} live set aside)`);
  console.log(`token radar: wrote ${outputArg}/board.json, ${outputArg}/data.js, ${outputArg}/dashboard (3 files), ${outputArg}/screenshots (${S} images) and ${outputArg}/dossier.json`);
}

main();
