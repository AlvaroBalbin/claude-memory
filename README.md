# claude-memory

An experiment in giving Claude Code an actual memory.

Not a framework, not a product, and not a theory of agent memory. It is my real setup, cleaned up and made generic. I have been running it across four repos for a few months now, it is sitting on around 500 memory files as I write this, and it is the single thing that made Claude Code stop feeling like a goldfish and start feeling like someone who has worked here before.

I put it up because a couple of people asked how I do it and sending the repo was easier than explaining it in a DM. Take what is useful, ignore the rest, none of it is precious.

![the doctor catching a thread that went stale](assets/demo.gif)

That is the health check. One command, and it flags the thread that has gone stale, any dead link, any file in the wrong place. That script is the whole reason this stays usable at 500 files instead of rotting like a giant CLAUDE.md.

## the problem

Claude Code forgets everything the moment a session ends. So you do one of two things:

1. Re-explain your project every time. Slow, and you forget half of it.
2. Dump everything into `CLAUDE.md` so it auto-loads. Works for a week, then `CLAUDE.md` is 40KB, gets re-sent on every single turn, and quietly rots because nobody prunes it.

Both fail for the same reason: there is no lifecycle. Facts go in, nothing ever comes out, and the always-loaded file is where you pay for it, every turn, forever.

## the idea

Treat memory like a cache hierarchy, because that is what it is.

| tier | what | loads when | budget |
|---|---|---|---|
| hot | `MEMORY.md`, a one-line-per-thread index | every session, automatically | ~10KB. this is the expensive one |
| warm | topic files, one fact each | on demand, when a link points at them | no cap, but one fact per file |
| cold | `_archive/` | never auto, grep only | unbounded |

The hot file is a table of contents, not the content. One line per open thread or standing rule, each linking `[[to-a-topic-file]]`. The detail lives in the warm files and only gets pulled in when the task actually needs it. Old threads get demoted out of hot down into the index. Dead ones move to cold storage. Nothing ever gets deleted.

That is basically the whole trick. The thing that loads every turn stays tiny and true, and the depth is one link away when you want it. Everything else in here just exists to keep that one file honest.

## why the budget matters

`MEMORY.md` is re-sent on every turn of every session. A KB there is not paid once, it is paid thousands of times. So the hot file has a hard byte budget and a script that yells at you when you blow it. Everything else in the system exists to keep that one file small and true.

## what is in here

```
memory/
  MEMORY.md                 the hot index (template, start here)
  MEMORY-ARCHITECTURE.md    the constitution. the rules that keep it working at 500 files
  MEMORY-INDEX.md           full catalog of every topic file
  MEMORY-ARCHIVE.md         superseded / closed history
  example-*.md              two real-shaped topic files so you can see the format
scripts/
  memory-doctor.mjs         read-only health check. run it weekly
skills/
  remember/                 the write path. how a new memory gets saved correctly
  memory-gc/                the maintenance path. fixes drift the doctor finds
install/
  CLAUDE-memory-block.md    paste this into your project CLAUDE.md to wire it up
```

## install

1. Copy `memory/` into your project (I keep mine at `.claude/projects/<project>/memory/`, anywhere stable works).
2. Copy `scripts/memory-doctor.mjs` and the two `skills/` folders into your `~/.claude/`.
3. Paste the block from `install/CLAUDE-memory-block.md` into your project `CLAUDE.md`. That block is what teaches Claude the format and tells it to check memory at the start of a session and write to it when something durable happens.
4. Delete the example topic files and start writing your own.

That is it. There is no dependency, no install step, no service. It is markdown files and one Node script.

## the format

Every topic file is one fact with frontmatter:

```markdown
---
name: prefer_pytest_over_unittest
description: written as a decision hook. when would a future session need this
metadata:
  type: user | feedback | project | reference
---

The actual fact. For feedback/project also add:
**Why:** the reason, so a future session does not re-litigate it.
**How to apply:** the concrete thing to do.

Link related memories liberally with [[their-slug]].
```

The `description` is the important line. It is not a summary, it is a hook: "when would a future session need to read this." That is what makes recall work, because a session skims descriptions to decide what to open.

## the four types

- **user** who you are. role, preferences, how you like to work.
- **feedback** a correction or a confirmed approach. always with the why, or it gets ignored next time.
- **project** ongoing work, goals, constraints that are not derivable from the code or git history.
- **reference** pointers to external things. dashboards, tickets, docs.

Rule of thumb for whether something is a memory at all: will a future session need it to act correctly, and can it not just read it off the code or git log? Yes to both, it is a memory. Otherwise it is not.

## the doctor

```
node scripts/memory-doctor.mjs path/to/memory
```

Read-only. It checks the hot file is under budget, that no thread has gone stale, that every `[[link]]` resolves, that no file is orphaned or misplaced, that there are no duplicate slugs. Run it weekly, or wire it into a session-end routine. The `memory-gc` skill fixes what it finds.

This is the part people skip and it is the part that matters. A memory system with no gardener becomes the 40KB `CLAUDE.md` you were trying to escape. The doctor is how it stays honest at 500 files instead of collapsing at 50.

## what I actually learned running this

- The hot index is everything. If it is honest and small, the whole thing works. If it bloats, nothing else matters.
- One fact per file. The urge to append to an existing file is where duplicates and stale claims come from. New event, new file.
- Write the index line in the same edit as the file. An orphan memory silently stops existing, which is worse than not writing it.
- Dates in filenames for events, no dates for standing rules. Rules get edited in place, events never do.
- Never delete. Archiving is free and future-you will want to know why a thing was tried and dropped.
- Memories are point-in-time. A memory that cites a file or line can be wrong six weeks later. Treat them as leads to verify, not gospel.

## honest caveats

This is opinionated and it is shaped around how I work. The byte budgets, the eight-thread cap on the hot index, the naming, all of it is tuned to one person and four repos. It is not a general theory of agent memory. It is a thing that works for me that I bothered to write down. If it gives you a better starting point than a giant `CLAUDE.md`, it did its job.

MIT. Do whatever.
