# Memory Architecture (the constitution)

> How this memory system works, why, and the lifecycle rules that keep it useful at
> hundreds of files. This doc governs. The `remember` skill implements the write path,
> and `memory-gc` implements maintenance. Read this if any rule below is unclear;
> do not improvise new conventions.

## 1. The tiers (what loads when)

| Tier | File(s) | Loads | Budget | Contains |
|---|---|---|---|---|
| L0 hot | `MEMORY.md` | every session, automatically | 10KB soft / 18KB hard | ACTIVE NOW threads (cap ~8), timeless rules, pinned orientation. One line per entry, detail NEVER here. |
| L1 warm | topic files (`*.md`, top level) | on demand via `[[slug]]` | one fact/thread per file | The actual content. Frontmatter + body. |
| L2 catalog | `MEMORY-INDEX.md` | on demand | one line per live file | Full categorized catalog of every LIVE topic file. |
| L3 cold | `MEMORY-ARCHIVE.md` + `_archive/*.md` | on demand / grep | unbounded | Superseded and closed history. Files MOVE to `_archive/` when only the archive references them. Never deleted. |

External stores with their own ownership (do not duplicate into memory):
- **Repo `CLAUDE.md`** - durable per-repo orientation (auto-loads in-repo).
- **Global `CLAUDE.md`** - stable cross-repo orientation only, nothing volatile.
- **Git history / code** - never record what the repo already records.
- **Your issue tracker / docs** - team-facing records live there, not here.

Decision rule for where a fact goes: will a future session need it to act correctly,
and is it non-derivable from code/git? Yes to both = memory. Team needs to see it =
your tracker (too). Only this conversation needs it = nowhere.

## 2. Topic file format

```markdown
---
name: <kebab_or_snake_slug, matches filename>
description: <one line, written as a DECISION HOOK: when would a future session need this>
metadata:
  type: user | feedback | project | reference
  status: active | historical | superseded   # optional; absent = active
  superseded_by: <slug>                       # required iff status: superseded
---

<the fact. For feedback/project: **Why:** and **How to apply:** lines.
Link related memories liberally with [[slug]].>
```

- `status: historical` = a correct record of a past event/decision (ship logs). Stays
  in `MEMORY-INDEX.md`, useful for "what happened last month".
- `status: superseded` = replaced by a better file. Gets an ARCHIVE line and the file
  moves to `_archive/` at the next GC. Always set `superseded_by`.

## 3. Naming

- **Timeless rules and standing facts**: undated slug (`prefer_pytest`,
  `deploy_target_is_fly`). These files get UPDATED in place, never forked.
- **Events, ships, decisions, incidents**: dated slug (`auth_refactor_shipped_2026_01_15`).
  Dates are absolute, `YYYY_MM_DD` suffix.
- New information about an EXISTING topic updates the existing file. A new dated
  sibling is only for a genuinely new event. The doctor flags same-base duplicates.

## 4. Lifecycle (the state machine)

```
write -> ACTIVE NOW line (if open thread)         [hot]
      -> or MEMORY-INDEX.md line (if not hot)     [warm]

ACTIVE NOW line: demote to INDEX when the thread ships/closes,
                 OR when its newest date is > 14 days old (doctor flags it).
                 Demotion = fold any hot-only detail into the topic file first.

topic file: superseded  -> status+superseded_by in frontmatter,
                           INDEX line moves to ARCHIVE with "SUPERSEDED BY [[new]]",
                           file moves to _archive/ at next GC.
            thread dead -> ARCHIVE line with the close-out reason, file to _archive/.

NOTHING is ever deleted. _archive/ is grep-searchable cold storage.
```

Invariant: **a file's disk location matches its index location.** Top level = referenced
from `MEMORY.md` or `MEMORY-INDEX.md`. `_archive/` = referenced only from
`MEMORY-ARCHIVE.md`. The doctor's "misplaced" check enforces this.

Invariant: **every topic file is reachable from exactly one primary index.** An orphan
(no index references it) is a bug: it silently stops existing for future sessions.
Write the index line in the SAME edit as the file, always.

## 5. Automation (what keeps it honest)

- **`node scripts/memory-doctor.mjs <memory-dir>`** - read-only health check:
  hot-index size, ACTIVE NOW cap + staleness, broken `[[links]]`, dead index targets,
  orphans, misplaced files, duplicate slugs, frontmatter lint. Exit 1 on hard fail.
- **`memory-gc` skill** - runs the doctor, then fixes what it reports (mechanical moves
  and index repairs are done directly, ACTIVE NOW demotions are judgment). Logs each
  pass to `MEMORY-MAINTENANCE.md`.
- **Cadence**: run the doctor at session end and fix warnings inline (< 2 min) or leave
  a dated TODO. A full `memory-gc` pass runs when the doctor shows > 10 warnings-worth
  of drift, or roughly weekly.

## 6. Recall path (how a session finds things)

1. `MEMORY.md` auto-loads: ACTIVE NOW + rules + pins.
2. Follow `[[slug]]` links to topic files, reading only what the task needs.
3. Catalog lookup: `MEMORY-INDEX.md` by category.
4. Keyword recall when the index fails: `grep` the memory dir (including `_archive/`),
   descriptions first (`^description:`), then bodies.
5. History: `MEMORY-ARCHIVE.md` for what was tried and superseded, so decisions are
   not re-litigated. Check the archive BEFORE proposing something that sounds new.

## 7. Budgets and why they exist

- `MEMORY.md` is re-sent every turn of every session, so each KB here is paid thousands
  of times. 10KB soft target, 18KB hard cap (auto-load can silently truncate a very
  large file). The doctor warns at 10KB and fails at 18KB.
- ACTIVE NOW cap ~8 is a soft attention budget, not a hard rule: in a busy week it may
  run over, but every entry must be genuinely open and recently dated. The 14-day
  staleness flag is the real enforcement.
- Topic files have no size cap, but a file > 30KB is usually several facts wearing one
  slug. Split it when it is next touched.
