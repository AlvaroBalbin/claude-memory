#!/usr/bin/env node
// memory-doctor.mjs - automated health check for a Claude file-based memory directory.
// Usage: node memory-doctor.mjs <memory-dir>
// Read-only: prints a report, never modifies files. Exit 1 only on hard failures.
//
// Checks:
//  1. hot-size      MEMORY.md byte budget (warn > 10KB soft, fail > 18KB hard)
//  2. active-cap    ACTIVE NOW entry count vs cap (8)
//  3. active-stale  ACTIVE NOW entries whose newest embedded date is > 14 days old
//  4. links         [[slug]] wiki-links that resolve to no file (top-level or _archive)
//  5. index-targets [text](file.md) links in control files pointing at missing files
//  6. orphans       topic files referenced by NO index file (undiscoverable)
//  7. misplaced     files referenced only from MEMORY-ARCHIVE.md but still top-level
//                   (should live in _archive/), and frontmatter status: superseded
//                   files still top-level
//  8. duplicates    slugs identical after stripping date suffixes (same topic, N files)
//  9. frontmatter   topic files missing frontmatter or a description line

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || process.cwd();
if (!existsSync(join(dir, 'MEMORY.md'))) {
  console.error(`No MEMORY.md in ${dir} - is this a memory directory?`);
  process.exit(2);
}

const HOT_SOFT = 10 * 1024;
const HOT_HARD = 18 * 1024;
const ACTIVE_CAP = 8;
const STALE_DAYS = 14;
const LIST_MAX = 15;

const CONTROL = new Set([
  'MEMORY.md', 'MEMORY-INDEX.md', 'MEMORY-ARCHIVE.md',
  'MEMORY-MAINTENANCE.md', 'MEMORY-ARCHITECTURE.md', 'MEMORY-HEALTH.md',
]);

// HTML comments hold documented examples (broken links, placeholder targets) on purpose.
// Strip them before any reference/link check so the tool does not flag its own examples.
const stripComments = (t) => t.replace(/<!--[\s\S]*?-->/g, '');
const readIf = (p) => (existsSync(p) ? stripComments(readFileSync(p, 'utf8')) : '');
const mdFiles = (d) =>
  existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.md')) : [];

const topFiles = mdFiles(dir);
const archFiles = mdFiles(join(dir, '_archive'));
const topicFiles = topFiles.filter((f) => !CONTROL.has(f));

const slug = (f) => f.replace(/\.md$/i, '');
const topSlugs = new Set(topicFiles.map(slug));
const archSlugs = new Set(archFiles.map(slug));
const allSlugs = new Set([...topSlugs, ...archSlugs]);

// frontmatter name: slugs can differ from filenames; index both
const fileText = new Map(); // filename -> content (top-level topics only)
for (const f of topicFiles) fileText.set(f, readIf(join(dir, f)));
for (const [f, text] of fileText) {
  const m = text.match(/^---\n[\s\S]*?^name:\s*(\S+)/m);
  if (m) allSlugs.add(m[1]);
}
for (const f of archFiles) {
  const m = readIf(join(dir, '_archive', f)).match(/^---\n[\s\S]*?^name:\s*(\S+)/m);
  if (m) allSlugs.add(m[1]);
}

const memText = readIf(join(dir, 'MEMORY.md'));
const indexText = readIf(join(dir, 'MEMORY-INDEX.md'));
const archiveText = readIf(join(dir, 'MEMORY-ARCHIVE.md'));

const problems = { warn: 0, fail: 0 };
const lines = [];
const section = (title) => lines.push('', `## ${title}`);
const emit = (level, msg) => {
  lines.push(`${level === 'ok' ? 'OK  ' : level === 'warn' ? 'WARN' : 'FAIL'}  ${msg}`);
  if (level === 'warn') problems.warn++;
  if (level === 'fail') problems.fail++;
};
const listSome = (arr) => {
  for (const item of arr.slice(0, LIST_MAX)) lines.push(`      - ${item}`);
  if (arr.length > LIST_MAX) lines.push(`      ... +${arr.length - LIST_MAX} more`);
};

// ---- 1. hot size ----
section('1. Hot index size');
const hotBytes = statSync(join(dir, 'MEMORY.md')).size;
if (hotBytes > HOT_HARD) emit('fail', `MEMORY.md is ${hotBytes} bytes (> ${HOT_HARD} hard cap, auto-load at risk)`);
else if (hotBytes > HOT_SOFT) emit('warn', `MEMORY.md is ${hotBytes} bytes (> ${HOT_SOFT} soft target). Demote or tighten.`);
else emit('ok', `MEMORY.md is ${hotBytes} bytes (soft target ${HOT_SOFT})`);

// ---- 2 + 3. ACTIVE NOW ----
section('2. ACTIVE NOW discipline');
const activeMatch = memText.match(/^##[^\n]*ACTIVE NOW[^\n]*\n([\s\S]*?)(?=^## |\n*$(?![\s\S]))/m);
const activeBody = activeMatch ? activeMatch[1] : '';
const activeEntries = activeBody.split('\n').filter((l) => /^- /.test(l.trim()));
if (activeEntries.length > ACTIVE_CAP)
  emit('warn', `${activeEntries.length} ACTIVE NOW entries (cap ${ACTIVE_CAP}). Demote finished/stale threads to the index.`);
else emit('ok', `${activeEntries.length} ACTIVE NOW entries (cap ${ACTIVE_CAP})`);

const today = new Date();
const staleCutoff = new Date(today.getTime() - STALE_DAYS * 86400000);
const staleEntries = [];
for (const entry of activeEntries) {
  const dates = [...entry.matchAll(/20\d\d[-_](\d\d)[-_](\d\d)/g)].map((m) =>
    new Date(m[0].replace(/_/g, '-')));
  if (!dates.length) continue;
  const newest = new Date(Math.max(...dates));
  if (newest < staleCutoff)
    staleEntries.push(`(newest date ${newest.toISOString().slice(0, 10)}) ${entry.trim().slice(0, 110)}`);
}
if (staleEntries.length) {
  emit('warn', `${staleEntries.length} ACTIVE NOW entries with no date newer than ${STALE_DAYS} days - review for demotion:`);
  listSome(staleEntries);
} else emit('ok', `no ACTIVE NOW entry older than ${STALE_DAYS} days by embedded dates`);

// ---- 4. wiki links ----
section('3. [[wiki-link]] integrity');
const resolves = (s) => {
  if (allSlugs.has(s)) return true;
  for (const t of allSlugs) {
    if (t.startsWith(s + '_') || s.startsWith(t + '_')) return true; // date-suffix tolerance
  }
  return false;
};
const brokenByFile = [];
const scanLinks = (label, text) => {
  const broken = new Set();
  for (const m of text.matchAll(/\[\[([a-zA-Z0-9_./-]+)\]\]/g)) {
    if (m[1] === 'name' || m[1] === 'slug' || m[1] === 'their-name') continue; // template text
    if (!resolves(m[1])) broken.add(m[1]);
  }
  if (broken.size) brokenByFile.push(`${label}: ${[...broken].join(', ')}`);
  return broken.size;
};
let brokenCount = 0;
brokenCount += scanLinks('MEMORY.md', memText);
brokenCount += scanLinks('MEMORY-INDEX.md', indexText);
brokenCount += scanLinks('MEMORY-ARCHIVE.md', archiveText);
for (const [f, text] of fileText) brokenCount += scanLinks(f, text);
if (brokenCount) {
  emit('warn', `${brokenCount} broken [[links]] (no matching file top-level or in _archive/):`);
  listSome(brokenByFile);
} else emit('ok', 'all [[links]] resolve to a file');

// ---- 5. markdown link targets in control files ----
section('4. Index -> file targets');
const missingTargets = [];
for (const [label, text] of [['MEMORY.md', memText], ['MEMORY-INDEX.md', indexText], ['MEMORY-ARCHIVE.md', archiveText]]) {
  for (const m of text.matchAll(/\]\(([a-zA-Z0-9_./-]+\.md)\)/g)) {
    const target = m[1].replace(/^\.\//, '');
    if (CONTROL.has(target)) continue;
    if (!existsSync(join(dir, target)) && !existsSync(join(dir, '_archive', target)))
      missingTargets.push(`${label} -> ${target}`);
  }
}
if (missingTargets.length) {
  emit('warn', `${missingTargets.length} index links point at files that do not exist:`);
  listSome([...new Set(missingTargets)]);
} else emit('ok', 'every index (file.md) link resolves');

// ---- 6. orphans ----
section('5. Orphan topic files');
const anyIndex = memText + '\n' + indexText + '\n' + archiveText;
const orphans = topicFiles.filter((f) => {
  const s = slug(f);
  return !anyIndex.includes(s);
});
if (orphans.length) {
  emit('warn', `${orphans.length} topic files referenced by NO index file (undiscoverable):`);
  listSome(orphans);
} else emit('ok', 'every topic file appears in at least one index');

// ---- 7. misplaced (archive-indexed but top-level, or status superseded) ----
section('6. Misplaced files (belong in _archive/)');
const misplaced = [];
for (const f of topicFiles) {
  const s = slug(f);
  const inArchiveIdx = archiveText.includes(s);
  const inLiveIdx = memText.includes(s) || indexText.includes(s);
  const status = (fileText.get(f) || '').match(/^\s*status:\s*(\S+)/m)?.[1];
  if (status === 'superseded' || status === 'archived') misplaced.push(`${f} (frontmatter status: ${status})`);
  else if (inArchiveIdx && !inLiveIdx) misplaced.push(`${f} (only MEMORY-ARCHIVE.md references it)`);
}
if (misplaced.length) {
  emit('warn', `${misplaced.length} top-level files look archived - move to _archive/ during GC:`);
  listSome(misplaced);
} else emit('ok', 'no archived-looking files in the top-level directory');

// ---- 8. duplicate topics ----
section('7. Duplicate topic candidates');
const base = (s) => s.replace(/_20\d\d(_\d\d){2}.*$/, '');
const groups = new Map();
for (const s of topSlugs) {
  const b = base(s);
  if (!groups.has(b)) groups.set(b, []);
  groups.get(b).push(s);
}
const dupes = [...groups.values()].filter((g) => g.length > 1);
if (dupes.length) {
  emit('warn', `${dupes.length} slug groups share a base name (verify one is canonical, supersede the rest):`);
  listSome(dupes.map((g) => g.join('  |  ')));
} else emit('ok', 'no same-base duplicate slugs');

// ---- 9. frontmatter lint ----
section('8. Frontmatter lint');
const badFm = [];
for (const [f, text] of fileText) {
  if (!text.startsWith('---')) badFm.push(`${f} (no frontmatter)`);
  else if (!/^description:/m.test(text)) badFm.push(`${f} (no description)`);
}
if (badFm.length) {
  emit('warn', `${badFm.length} topic files with frontmatter problems:`);
  listSome(badFm);
} else emit('ok', 'all topic files have frontmatter with a description');

// ---- summary ----
lines.unshift(
  `# memory-doctor report`,
  `dir: ${dir}`,
  `date: ${today.toISOString().slice(0, 10)}`,
  `files: ${topicFiles.length} topic (top-level) + ${archFiles.length} in _archive/ + ${topFiles.length - topicFiles.length} control`,
);
lines.push('', `## Summary: ${problems.fail} FAIL, ${problems.warn} WARN`);
console.log(lines.join('\n'));
process.exit(problems.fail ? 1 : 0);
