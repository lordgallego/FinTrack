import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const OTA_DIR = path.join(DIST_DIR, 'ota');

const EXCLUDED_TOP_LEVEL = new Set(['ota', 'sw.js', 'manifest.webmanifest']);

function collectFiles(dir, relPrefix = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    if (!relPrefix && EXCLUDED_TOP_LEVEL.has(entry.name)) continue;

    const fullPath = path.join(dir, entry.name);
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath, relPath));
    } else if (entry.isFile()) {
      files.push({ relPath, fullPath });
    }
  }
  return files;
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('[OTA] dist/ directory not found. Run vite build first.');
    process.exit(1);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  const baseVersion = String(pkg.version || '1.0.0').trim();
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');

  // 1. Collect all web assets and compute a deterministic content hash (identical across Vercel & CI!)
  const filesBeforeTag = collectFiles(DIST_DIR);
  const contentHasher = crypto.createHash('sha256');
  for (const file of filesBeforeTag) {
    contentHasher.update(file.relPath);
    contentHasher.update('\0');
    // Strip any previously injected bundle-version meta before hashing so re-runs stay deterministic
    let buf = fs.readFileSync(file.fullPath);
    if (file.relPath === 'index.html') {
      const stripped = buf
        .toString('utf8')
        .replace(/\s*<meta name="gastotaka-bundle-version" content="[^"]*"\s*\/?>/g, '');
      buf = Buffer.from(stripped, 'utf8');
    }
    contentHasher.update(buf);
    contentHasher.update('\0');
  }

  const shortHash = contentHasher.digest('hex').slice(0, 8);
  const bundleVersion = `${baseVersion}-${shortHash}`;

  // 2. Embed the bundle version into dist/index.html so both APK and OTA updates know their exact version
  if (fs.existsSync(indexHtmlPath)) {
    let html = fs.readFileSync(indexHtmlPath, 'utf8');
    html = html.replace(
      /\s*<meta name="gastotaka-bundle-version" content="[^"]*"\s*\/?>/g,
      ''
    );
    html = html.replace(
      '</head>',
      `    <meta name="gastotaka-bundle-version" content="${bundleVersion}" />\n  </head>`
    );
    fs.writeFileSync(indexHtmlPath, html, 'utf8');
  }

  // 3. Build standard ZIP archive (index.html at root) for @capgo/capacitor-updater
  const filesToPack = collectFiles(DIST_DIR);
  const zipInput = {};
  for (const file of filesToPack) {
    zipInput[file.relPath] = new Uint8Array(fs.readFileSync(file.fullPath));
  }

  const zipBytes = zipSync(zipInput, { level: 6 });
  fs.mkdirSync(OTA_DIR, { recursive: true });

  const zipPath = path.join(OTA_DIR, 'bundle.zip');
  fs.writeFileSync(zipPath, zipBytes);

  const zipSha256 = crypto.createHash('sha256').update(zipBytes).digest('hex');
  const sizeKB = Math.max(1, Math.round(zipBytes.byteLength / 1024));

  const rawBaseUrl = (
    process.env.VITE_OTA_BASE_URL ||
    process.env.VITE_SITE_URL ||
    'https://gastotaka.vercel.app'
  )
    .trim()
    .replace(/\/+$/, '');

  const manifest = {
    version: bundleVersion,
    nativeVersion: baseVersion,
    minNativeVersion: '1.1.0',
    publishedAt: new Date().toISOString(),
    url: `${rawBaseUrl}/ota/bundle.zip`,
    apkUrl: 'https://github.com/lordgallego/FinTrack/releases/download/android-latest/GastoTaka.apk',
    sha256: zipSha256,
    sizeKB,
    notes: 'Latest GastoTaka features, fixes, and performance improvements.',
  };

  fs.writeFileSync(
    path.join(OTA_DIR, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8'
  );

  console.log(`[OTA] Built bundle ${bundleVersion} (${sizeKB} KB) -> dist/ota/bundle.zip`);
}

main();
