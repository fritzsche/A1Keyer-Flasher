#!/usr/bin/env node
// vendor.mjs — fetch an A1Keyer release, verify SHA-256s, and write
// ./<asset>.bin files + ./manifest.json into the flasher repo.
//
// Usage: node scripts/vendor.mjs [version]
//   version: a tag like v0.1.0, or "latest" (default).
//
// Looks for these asset patterns on the release:
//   a1keyer-cardputer-vX.Y.Z.bin         → "app" mode (app update only)
//   a1keyer-cardputer-vX.Y.Z-merged.bin  → "full" mode (bootloader+partitions+otadata+app)
//
// Whichever are present are downloaded and the manifest is built with
// the corresponding mode entries. If only one is present, the UI hides
// the mode selector.

import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const OWNER = 'fritzsche';
const REPO = 'A1Keyer';
const APP_PATTERN = /^a1keyer-cardputer-v(\d+\.\d+\.\d+)\.bin$/;
const MERGED_PATTERN = /^a1keyer-cardputer-v(\d+\.\d+\.\d+)-merged\.bin$/;

const MODES = {
  full: {
    id: 'full',
    label: 'Full flash — recommended for new devices. Erases stored data: keyer settings (WPM, frequency, volume, keyer type, radio-keying output) AND saved Wi-Fi credentials. Use this if you want a clean state.',
    offset: '0x0',
    eraseAll: true,
  },
  app: {
    id: 'app',
    label: 'App update only — preserves stored data: keyer settings AND saved Wi-Fi credentials. Use this to upgrade without losing your configuration.',
    offset: '0x10000',
    eraseAll: false,
  },
};

const versionArg = process.argv[2] || 'latest';
const apiUrl =
  versionArg === 'latest'
    ? `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`
    : `https://api.github.com/repos/${OWNER}/${REPO}/releases/tags/${versionArg}`;

console.log(`Fetching release info: ${apiUrl}`);
const res = await fetch(apiUrl, {
  headers: { Accept: 'application/vnd.github+json' },
});
if (!res.ok) {
  console.error(`GitHub API responded ${res.status}`);
  process.exit(1);
}
const data = await res.json();

const appAsset = (data.assets || []).find((a) => APP_PATTERN.test(a.name));
const mergedAsset = (data.assets || []).find((a) => MERGED_PATTERN.test(a.name));
if (!appAsset && !mergedAsset) {
  console.error(`No matching assets in release ${data.tag_name} (looked for app and merged patterns).`);
  process.exit(1);
}

const bodyText = data.body || '';

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Look up a release-body SHA for a specific asset name. Returns null
// if not present. The release body can document SHAs in either of
// these forms:
//   SHA256 (<filename>): <hex>     (GitHub checksums.txt style)
//   <filename>: <hex>
// If neither matches, the local SHA from the download is trusted as
// is (the GitHub release is the trusted source).
function findBodySha(filename) {
  const re1 = new RegExp(`SHA256\\s*\\(\\s*${escapeRegex(filename)}\\s*\\)\\s*:?\\s*([a-f0-9]{64})`, 'i');
  const m1 = bodyText.match(re1);
  if (m1) return m1[1].toLowerCase();
  const re2 = new RegExp(`(?:^|\\n)\\s*${escapeRegex(filename)}\\s*:\\s*([a-f0-9]{64})`, 'i');
  const m2 = bodyText.match(re2);
  if (m2) return m2[1].toLowerCase();
  return null;
}

async function download(asset) {
  console.log(`Downloading ${data.tag_name}: ${asset.name} (${asset.size} bytes)`);
  const dlRes = await fetch(asset.browser_download_url);
  if (!dlRes.ok) {
    console.error(`Asset download responded ${dlRes.status}`);
    process.exit(1);
  }

  const hasher = createHash('sha256');
  const chunks = [];
  let received = 0;
  const total = parseInt(dlRes.headers.get('content-length') || String(asset.size), 10);
  for await (const chunk of dlRes.body) {
    chunks.push(chunk);
    hasher.update(chunk);
    received += chunk.length;
    process.stdout.write(`\r  ${(received / 1024).toFixed(0)} / ${(total / 1024).toFixed(0)} KB`);
  }
  process.stdout.write('\n');

  const actualSha = hasher.digest('hex');
  return { filename: asset.name, buffer: Buffer.concat(chunks), size: received, sha256: actualSha };
}

const downloaded = [];
for (const asset of [appAsset, mergedAsset].filter(Boolean)) {
  const r = await download(asset);
  const expectedSha = findBodySha(asset.name);
  if (expectedSha && expectedSha !== r.sha256) {
    console.error(`Checksum mismatch for ${r.filename}:`);
    console.error(`  body SHA:  ${expectedSha}`);
    console.error(`  actual:    ${r.sha256}`);
    process.exit(1);
  }
  downloaded.push(r);
}

const manifestModes = [];
for (const r of downloaded) {
  await writeFile(r.filename, r.buffer);
  console.log(`Wrote ${r.filename} (${r.size} bytes), SHA-256 ${r.sha256}.`);

  const id = MERGED_PATTERN.test(r.filename) ? 'full' : 'app';
  const m = MODES[id];
  manifestModes.push({
    id: m.id,
    label: m.label,
    filename: r.filename,
    size: r.size,
    sha256: r.sha256,
    offset: m.offset,
    eraseAll: m.eraseAll,
  });
}

const modeOrder = { full: 0, app: 1 };
manifestModes.sort((a, b) => modeOrder[a.id] - modeOrder[b.id]);

const manifest = {
  version: data.tag_name,
  modes: manifestModes,
};
await writeFile('manifest.json', JSON.stringify(manifest, null, 2) + '\n');
console.log(`Wrote manifest.json: ${data.tag_name}, modes: ${manifestModes.map((m) => m.id).join(', ')}`);
