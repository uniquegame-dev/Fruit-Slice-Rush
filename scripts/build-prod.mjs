import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');

// Force production mode cross-platform (Windows PowerShell, cmd, macOS, Linux).
const env = { ...process.env, NODE_ENV: 'production' };
const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');

console.log('[build-prod] Building Fruit Slice Rush in production mode...');
execFileSync(process.execPath, [viteBin, 'build', '--mode', 'production'], {
  cwd: ROOT_DIR,
  env,
  stdio: 'inherit',
});

// Post-build verification checks so dev hooks or dev servers can never ship.
if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  throw new Error('[build-prod] Missing dist/index.html after build.');
}
if (!fs.existsSync(ASSETS_DIR)) {
  throw new Error('[build-prod] Missing dist/assets directory after build.');
}

const woodPath = path.join(
  DIST_DIR,
  'src',
  'assets',
  'images',
  'dark_wood_board_1798556412459.jpg'
);
if (!fs.existsSync(woodPath)) {
  throw new Error('[build-prod] Missing bundled board image in dist/src/assets/images/.');
}

const forbiddenPatterns = [
  { label: '__FSR_DEBUG__ hook', regex: /__FSR_DEBUG__/ },
  { label: 'React jsxDEV runtime', regex: /\bjsxDEV\b/ },
  { label: 'Dev server reference', regex: /localhost:3000|127\.0\.0\.1:3000/ },
  { label: 'Vite dev dependency path', regex: /\/node_modules\/\.vite\// },
];

const filesToScan = [
  path.join(DIST_DIR, 'index.html'),
  ...fs
    .readdirSync(ASSETS_DIR)
    .filter((f) => f.endsWith('.js') || f.endsWith('.css'))
    .map((f) => path.join(ASSETS_DIR, f)),
];

for (const filePath of filesToScan) {
  const content = fs.readFileSync(filePath, 'utf8');
  for (const check of forbiddenPatterns) {
    if (check.regex.test(content)) {
      throw new Error(
        `[build-prod] Verification failed: found ${check.label} in ${path.relative(ROOT_DIR, filePath)}`
      );
    }
  }
}

console.log(
  `[build-prod] Verified ${filesToScan.length} release artifacts: production mode, zero debug hooks, zero dev-server references.`
);
