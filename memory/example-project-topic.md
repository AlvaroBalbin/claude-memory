---
name: auth_refactor_shipped_2026_01_15
description: record of the JWT to session-cookie migration. read if touching auth, login, or session handling.
metadata:
  type: project
  status: historical
---

2026-01-15: Migrated auth from stateless JWT in localStorage to httpOnly session
cookies backed by a `sessions` table. Shipped and verified in prod.

**Why:** XSS could read the JWT out of localStorage. httpOnly cookies close that, and
server-side sessions let us revoke on logout, which the old scheme could not.

**How to apply:**
- Auth state now lives in the `sessions` table, keyed by an opaque cookie. Do not
  reintroduce token-in-localStorage anywhere.
- The mobile client was the migration blocker (it had no cookie jar). It now uses a
  bearer token against the same session store, so there is one source of truth.

Related: [[user_profile]]
