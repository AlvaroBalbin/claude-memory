# Paste this into your project CLAUDE.md

Everything below the line goes into your project's `CLAUDE.md` (or a global one).
Change the one path to point at where you put the `memory/` directory. That is the
whole install: this block is what teaches Claude the format and tells it to read
memory at the start of a session and write to it when something durable happens.

---

## Memory

You have a persistent file-based memory at `<path>/memory/`. Each memory is one file
holding one fact, with frontmatter:

```markdown
---
name: <short-kebab-or-snake-slug, matches filename>
description: <one-line hook: when would a future session need this>
metadata:
  type: user | feedback | project | reference
---

<the fact. for feedback/project, follow with **Why:** and **How to apply:** lines.
link related memories with [[their-name]].>
```

`MEMORY.md` is the hot index and loads automatically. It is a table of contents: one
line per open thread or standing rule, each linking `[[a-topic-file]]`. The detail
lives in the topic file, never in `MEMORY.md`. Follow the `[[links]]` to read only
what the current task needs.

The types: `user` (who the user is, how they work), `feedback` (a correction or
confirmed approach, always with the why), `project` (ongoing work and constraints not
derivable from the code or git), `reference` (pointers to external things).

Before saving, check for an existing file that already covers it and update that
instead of duplicating. When you write a topic file, add its one-line index entry in
the SAME edit (to `MEMORY.md` if it is an open thread, else `MEMORY-INDEX.md`), or the
memory silently becomes undiscoverable. Standing rules get undated slugs and are edited
in place. Events get a `YYYY_MM_DD` dated slug and a new file each time. Never delete a
memory: move superseded ones to `_archive/`.

Do not save what the repo already records (code structure, git history, things in this
`CLAUDE.md`) or what only matters to the current conversation. The test: will a future
session need it to act correctly, and is it non-derivable from code and git? Both yes =
save it.

The rules that govern all of this are in `memory/MEMORY-ARCHITECTURE.md`. Run
`node scripts/memory-doctor.mjs <path>/memory` to health-check it.

Recalled memories are point-in-time observations, not live state. If one cites a file,
function, or line, verify it still exists before relying on it.
