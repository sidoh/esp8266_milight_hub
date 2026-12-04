import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'C:\\Users\\Paul\\Dev\\smart-spaces-suite\\esp8266_milight_hub';
const CAT_DIR = path.join(ROOT, 'tools', 'miboxer-catalog');
const IMG_DIR = path.join(CAT_DIR, 'images');
const ENRICHED_PATH = path.join(CAT_DIR, 'catalog_24ghz_enriched.json');
const REVIEW_DIR = path.join(CAT_DIR, 'removed_review');

if (fs.existsSync(REVIEW_DIR)) {
  fs.rmSync(REVIEW_DIR, { recursive: true, force: true });
}
fs.mkdirSync(REVIEW_DIR, { recursive: true });

const report = JSON.parse(fs.readFileSync(ENRICHED_PATH, 'utf8'));
const kept = report.items || [];
const dropped = report.dropped || [];

const keptBasenames = new Set(
  kept.map((x) => (x.localImage ? path.basename(x.localImage) : '')).filter(Boolean)
);

const allImageFiles = fs.readdirSync(IMG_DIR).filter((f) =>
  /\.(?:webp|png|jpe?g|svg)$/i.test(f)
);
const unkeptFiles = allImageFiles.filter((f) => !keptBasenames.has(f));

function tokenizeTitle(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean);
}

function tokenizeFilename(fname) {
  const withoutCat = fname.replace(/^.*?__/, '').replace(/\.[^.]+$/, '');
  return withoutCat
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok && tok !== 'b' && tok !== 'br');
}

// Score every (droppedItem, unkeptFile) pair for 1-to-1 matching
const candidatePairs = [];
for (let dIdx = 0; dIdx < dropped.length; dIdx++) {
  const dTokens = tokenizeTitle(dropped[dIdx].title);
  for (let fIdx = 0; fIdx < unkeptFiles.length; fIdx++) {
    const fTokens = tokenizeFilename(unkeptFiles[fIdx]);
    const fSet = new Set(fTokens);
    let hits = 0;
    for (const t of dTokens) {
      if (fSet.has(t) || fTokens.some((ft) => ft.startsWith(t) || t.startsWith(ft))) hits++;
    }
    const unionLen = Math.max(dTokens.length, fTokens.length, 1);
    const score = hits / unionLen;
    if (hits > 0) candidatePairs.push({ dIdx, fIdx, score, hits });
  }
}

candidatePairs.sort((a, b) => b.score - a.score || b.hits - a.hits);

const usedD = new Set();
const usedF = new Set();
const dToF = new Map();

for (const pair of candidatePairs) {
  if (usedD.has(pair.dIdx) || usedF.has(pair.fIdx)) continue;
  usedD.add(pair.dIdx);
  usedF.add(pair.fIdx);
  dToF.set(pair.dIdx, unkeptFiles[pair.fIdx]);
}

const rows = [];
for (let i = 0; i < dropped.length; i++) {
  const item = dropped[i];
  const matchedFile = dToF.get(i) || '';
  const num = String(i + 1).padStart(2, '0');
  const safeSlug = String(item.title || 'unnamed')
    .replace(/[^a-zA-Z0-9._+-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 65);

  let copiedName = '';
  if (matchedFile) {
    const ext = path.extname(matchedFile);
    copiedName = `${num}__${safeSlug}${ext}`;
    fs.copyFileSync(path.join(IMG_DIR, matchedFile), path.join(REVIEW_DIR, copiedName));
  }

  rows.push({
    num,
    title: item.title,
    reason: item.reason,
    originalFile: matchedFile,
    copiedName,
  });
}

// Copy any remaining unkept image files that didn't match a dropped record
let extraIdx = dropped.length;
for (let fIdx = 0; fIdx < unkeptFiles.length; fIdx++) {
  if (usedF.has(fIdx)) continue;
  extraIdx++;
  const num = String(extraIdx).padStart(2, '0');
  const fname = unkeptFiles[fIdx];
  const copiedName = `${num}__UNMATCHED__${fname}`;
  fs.copyFileSync(path.join(IMG_DIR, fname), path.join(REVIEW_DIR, copiedName));
  rows.push({
    num,
    title: `(Unmatched file) ${fname}`,
    reason: 'Not referenced in kept 75 items',
    originalFile: fname,
    copiedName,
  });
}

// Write a visual HTML contact sheet inside removed_review for side-by-side inspection
const htmlCards = rows.map((r) => `
  <div class="card">
    <div class="badge">#${r.num}</div>
    <div class="imgwrap">
      ${r.copiedName ? `<img src="${encodeURI(r.copiedName)}" alt="${r.title.replace(/"/g, '&quot;')}" />` : '<div class="noimg">No Image</div>'}
    </div>
    <div class="title">${r.title}</div>
    <div class="reason">${r.reason}</div>
    <div class="file">${r.copiedName || '(no local file)'}</div>
  </div>
`).join('\n');

const htmlDoc = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Removed MiBoxer Items (${rows.length}) — Review Sheet</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: #f8fafc; color: #0f172a; margin: 24px; }
    h1 { font-size: 1.35rem; margin-bottom: 6px; }
    p.sub { color: #475569; margin-top: 0; margin-bottom: 20px; font-size: 0.9rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
    .card { background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px; position: relative; display: flex; flex-direction: column; gap: 6px; }
    .badge { position: absolute; top: 10px; left: 10px; background: #e11d48; color: #fff; font-weight: 700; font-size: 0.75rem; padding: 2px 8px; border-radius: 6px; }
    .imgwrap { aspect-ratio: 1 / 1; display: flex; align-items: center; justify-content: center; border-bottom: 1px solid #f1f5f9; padding: 12px; }
    .imgwrap img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .title { font-weight: 700; font-size: 0.88rem; line-height: 1.3; margin-top: 4px; }
    .reason { font-size: 0.75rem; color: #b91c1c; background: #fef2f2; padding: 4px 6px; border-radius: 6px; }
    .file { font-size: 0.68rem; color: #64748b; word-break: break-all; }
  </style>
</head>
<body>
  <h1>Removed Catalog Items (${rows.length}) — Verification Sheet</h1>
  <p class="sub">Note the # numbers of any 2.4GHz lights or controllers you want restored to the catalog.</p>
  <div class="grid">${htmlCards}</div>
</body>
</html>`;

fs.writeFileSync(path.join(REVIEW_DIR, 'index.html'), htmlDoc, 'utf8');

console.log(`\nCopied ${rows.filter((r) => r.copiedName).length} removed images into:\n  ${REVIEW_DIR}\n`);
for (const r of rows) {
  console.log(`#${r.num} | ${r.title.padEnd(56)} | ${r.reason}`);
}