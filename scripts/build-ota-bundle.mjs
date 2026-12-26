import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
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

function resolveGitShortSha() {
  const envSha = (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    process.env.COMMIT_REF ||
    ''
  ).trim();
  if (/^[0-9a-f]{7,40}$/i.test(envSha)) {
    return envSha.slice(0, 7).toLowerCase();
  }
  try {
    const out = execSync('git rev-parse --short=7 HEAD', {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString('utf8')
      .trim();
    if (/^[0-9a-f]{7,12}$/i.test(out)) {
      return out.slice(0, 7).toLowerCase();
    }
  } catch {
    // Fallback to deterministic content hash if git metadata is unavailable
  }
  return '';
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('[OTA] dist/ directory not found. Run vite build first.');
    process.exit(1);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  const baseVersion = String(pkg.version || '1.0.0').trim();
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');

  // 1. Prefer Git commit short SHA so Vercel deploys & GitHub Actions APK builds share the exact same version ID
  let versionSuffix = resolveGitShortSha();
  if (!versionSuffix) {
    const filesBeforeTag = collectFiles(DIST_DIR);
    const contentHasher = crypto.createHash('sha256');
    for (const file of filesBeforeTag) {
      contentHasher.update(file.relPath);
      contentHasher.update('\0');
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
    versionSuffix = contentHasher.digest('hex').slice(0, 7);
  }

  const bundleVersion = `${baseVersion}+${versionSuffix}`;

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

  // Write a versioned filename so edge CDNs can never serve a stale ZIP against a fresh manifest.json
  const versionedZipName = `bundle-${versionSuffix}.zip`;
  fs.writeFileSync(path.join(OTA_DIR, versionedZipName), zipBytes);
  // Keep bundle.zip as well for backwards compatibility
  fs.writeFileSync(path.join(OTA_DIR, 'bundle.zip'), zipBytes);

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
    minNativeVersion: '1.2.0',
    publishedAt: new Date().toISOString(),
    url: `${rawBaseUrl}/ota/${versionedZipName}`,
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

  console.log(`[OTA] Built bundle ${bundleVersion} (${sizeKB} KB) -> dist/ota/${versionedZipName}`);
}

main();
