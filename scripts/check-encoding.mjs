import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.html', '.css', '.json', '.md', '.sql', '.yml', '.yaml']);
const SKIP = new Set(['node_modules', 'dist', '.git']);

function walk(dir) {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const rel = p.slice(ROOT.length + 1).replace(/\\/g, '/');
    if (e.isDirectory()) {
      if (SKIP.has(e.name) || rel.startsWith('server/data')) continue;
      out.push(...walk(p));
    } else if (EXTS.has(path.extname(e.name))) out.push(p);
  }
  return out;
}

// Real corruption markers. Keep this conservative to avoid false positives on Arabic text.
const BAD = [
  { re: /\uFFFD/, reason: 'replacement character (U+FFFD)' },
  { re: /ط[\u00A1-\u00FF]/, reason: 'mojibake (UTF-8 Arabic decoded as Latin-1/CP1252)' },
  { re: /ظ[\u00A1-\u00FF]/, reason: 'mojibake (UTF-8 Arabic decoded as Latin-1/CP1252)' },
  { re: /\u00D8[\u00A0-\u00BF]/, reason: 'mojibake (broken UTF-8 lead byte)' },
  { re: /\u00D9[\u00A0-\u00BF]/, reason: 'mojibake (broken UTF-8 lead byte)' },
  { re: /Ã[\u0080-\u00BF]/, reason: 'mojibake (UTF-8 bytes shown as Latin-1)' },
  { re: /Â[\u0080-\u00BF]/, reason: 'mojibake (stray C2 byte)' },
  { re: /â(?:€|\u2019|\u201C|\u201D|\u2013|\u2014|\u2026)/, reason: 'mojibake (smart punctuation corruption)' },
  { re: /ï»؟/, reason: 'mojibake (BOM bytes shown as text)' },
  { re: /\?\?\?/, reason: 'lost/garbled text placeholder (???)' },
];

const allowLine = (file, line) => {
  // allow literal examples inside this checker only
  if (file.endsWith('scripts/check-encoding.mjs')) return true;
  return false;
};

let bad = [];
for (const f of walk(ROOT)) {
  const buf = fs.readFileSync(f);
  const text = buf.toString('utf8');
  const round = Buffer.from(text, 'utf8');
  // Allow UTF-8 BOM on disk (round-trip differs only by BOM prefix)
  const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  if (!round.equals(buf) && !(hasBom && round.equals(buf.slice(3)))) {
    bad.push({ file: path.relative(ROOT,f).replace(/\\/g,'/'), line: 1, reason: 'file is not valid/clean UTF-8' });
    continue;
  }
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    const rel = path.relative(ROOT,f).replace(/\\/g,'/');
    if (allowLine(rel, line)) return;
    for (const b of BAD) {
      if (b.re.test(line)) { bad.push({ file: rel, line: i+1, reason: b.reason, sample: line.trim().slice(0,180) }); return; }
    }
  });
}

if (bad.length) {
  console.error('Encoding check failed. Fix garbled text and keep source files UTF-8:');
  for (const b of bad.slice(0,80)) console.error(` - ${b.file}:${b.line}: ${b.reason}${b.sample ? ' => ' + b.sample : ''}`);
  process.exit(1);
}
console.log('Encoding check passed.');
