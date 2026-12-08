import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSnapshot, buildRadar, boardIssue, dataScript } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const args = process.argv.slice(2);
let inputArg = '/input';
let outputArg = process.env.MAKEFUN_OUTPUT_DIR || '/output';

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--input' && args[i + 1] !== undefined) {
    inputArg = args[i + 1]!;
    i++;
  } else if (args[i] === '--output' && args[i + 1] !== undefined) {
    outputArg = args[i + 1]!;
    i++;
  }
}

let snapshotPath = inputArg;
if (!snapshotPath.endsWith('.json')) {
  snapshotPath = join(snapshotPath, 'snapshot.json');
}

if (!existsSync(snapshotPath)) {
  process.stderr.write(`Error: snapshot file not found at ${snapshotPath}\n`);
  process.exit(2);
}

let content: string;
try {
  content = readFileSync(snapshotPath, 'utf8');
} catch (err) {
  process.stderr.write(`Error reading snapshot file: ${err}\n`);
  process.exit(2);
}

let snapshot;
try {
  snapshot = parseSnapshot(content);
} catch (err) {
  process.stderr.write(`Error parsing snapshot: ${err}\n`);
  process.exit(1);
}

let board, radar;
try {
  const built = buildRadar(snapshot);
  board = built.board;
  radar = built.radar;
} catch (err) {
  process.stderr.write(`Error building radar: ${err}\n`);
  process.exit(1);
}

const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`Board validation error: ${issue}\n`);
  process.exit(1);
}

mkdirSync(outputArg, { recursive: true });

const boardJson = JSON.stringify({ rows: board }, null, 0) + '\n';
writeFileSync(join(outputArg, 'board.json'), boardJson, 'utf8');

const dataJs = dataScript(radar);
writeFileSync(join(outputArg, 'data.js'), dataJs, 'utf8');

const srcDashboard = join(__dirname, 'dashboard');
const destDashboard = join(outputArg, 'dashboard');
mkdirSync(destDashboard, { recursive: true });

let dashboardFilesCount = 0;
if (existsSync(srcDashboard)) {
  const entries = readdirSync(srcDashboard, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && !entry.name.startsWith('.')) {
      copyFileSync(join(srcDashboard, entry.name), join(destDashboard, entry.name));
      dashboardFilesCount++;
    }
  }
}

const srcScreenshots = join(__dirname, 'screenshots');
const destScreenshots = join(outputArg, 'screenshots');
mkdirSync(destScreenshots, { recursive: true });

const SCREENSHOT_NAME_REGEX = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
let screenshotsCount = 0;
if (existsSync(srcScreenshots)) {
  const entries = readdirSync(srcScreenshots, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && !entry.name.startsWith('.')) {
      if (!SCREENSHOT_NAME_REGEX.test(entry.name)) {
        process.stderr.write(`Error: invalid screenshot filename ${entry.name}\n`);
        process.exit(1);
      }
      copyFileSync(join(srcScreenshots, entry.name), join(destScreenshots, entry.name));
      screenshotsCount++;
    }
  }
}

if (screenshotsCount < 3) {
  process.stderr.write(`Error: found ${screenshotsCount} screenshots, expected at least 3\n`);
  process.exit(1);
}

try {
  const dossierBytes = buildDossier(outputArg, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  writeFileSync(join(outputArg, 'dossier.json'), dossierBytes);
} catch (err) {
  process.stderr.write(`Error building dossier: ${err}\n`);
  process.exit(1);
}

const writtenFiles = ['board.json', 'data.js', 'dossier.json', 'dashboard', 'screenshots'];
console.log(`Protocols: ${snapshot.protocols.length}, Watchlist: ${snapshot.watchlist.length}, Board rows: ${board.length}`);
console.log(`Wrote files: ${writtenFiles.join(', ')} to ${outputArg}`);
