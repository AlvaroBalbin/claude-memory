---
name: memory-gc
description: This skill should be used when the user says "run memory gc", "clean up memory", "run the memory doctor", "memory health check", "fix the memory index", "demote stale threads", or when memory-doctor reports drift (orphans, broken links, misplaced files, hot-index over budget). Trigger roughly weekly, or whenever a session-end check reports more than a couple of warnings. Runs the automated health check, fixes the mechanical findings directly, proposes the judgment calls, and logs the pass.
---

# memory-gc: keep the memory system healthy

Governing doc: `MEMORY-ARCHITECTURE.md` in the memory dir. Read it if unsure about a
rule, do not improvise new conventions.

## Step 1: diagnose (read-only)

```
node scripts/memory-doctor.mjs <memory-dir>
```

## Step 2: fix mechanical findings directly (no approval needed)

Work through the report top to bottom. These are safe, reversible, judgment-free:

- **Misplaced files** (referenced only by `MEMORY-ARCHIVE.md`, or `status: superseded`):
  move the file to `_archive/`. Links still resolve there.
- **Orphans** (no index references the file): read the frontmatter `description`, decide
  LIVE vs CLOSED from content and date. LIVE or historical-but-useful: add a one-line
  entry to the right `MEMORY-INDEX.md` category. CLOSED/superseded: add an ARCHIVE line
  and move to `_archive/`.
- **Broken [[links]]**: if a near-match file exists (date-suffix variant, renamed slug),
  fix the link. If the target never existed, leave it only if the linking file is active
  and the gap is real, otherwise remove the link.
- **Dead index targets**: repair or delete the index line.
- **Duplicate slug groups**: pick the canonical file (usually newest), mark the others
  `status: superseded` + `superseded_by`, archive them.
- **Frontmatter lint**: add the missing frontmatter/description from the file body.

## Step 3: judgment findings (propose, do not force)

- **ACTIVE NOW over cap / stale entries**: propose which lines to demote (fold any
  hot-only detail into the topic file FIRST, then replace the line with an index entry).
  Demote without asking only when the entry itself says done/shipped/verified and its
  newest date is > 14 days old. Otherwise list the proposal.
- **MEMORY.md over the 10KB soft target**: tighten wording, demote, or drop pins. Never
  silently delete a rule line.

## Step 4: verify and log

1. Re-run the doctor. The pass is done when mechanical warnings are gone (judgment items
   may remain as listed proposals).
2. Append a dated entry to `MEMORY-MAINTENANCE.md`: warnings before -> after, what
   moved/merged, open judgment items.

## Hard rules

- NEVER delete a memory file. Archive means move to `_archive/`.
- Index line and file change in the same edit, always (no new orphans).
- This skill maintains the system, it does not write new memories (that is `remember`).
