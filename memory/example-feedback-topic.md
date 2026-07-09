---
name: prefer_pytest
description: run pytest before every commit and prefer it over unittest. applies to any test-writing or pre-commit task.
metadata:
  type: feedback
---

2026-01-10: User said to always run the full test suite before committing, and to write
new tests with pytest, not unittest.

**Why:** A silent regression shipped once because a change was committed on a green
typecheck but a red test that nobody ran. The user does not want that to repeat.

**How to apply:**
- Before any commit of product code, run `pytest -q`. If it is red, do not commit, fix
  or report first.
- New tests use pytest style (plain `assert`, fixtures), not `unittest.TestCase`.
- This is not needed for docs-only or comment-only changes.

Related: [[user_profile]]
