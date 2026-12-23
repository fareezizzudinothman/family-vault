# Project Status

Last updated: 2026-12-23

- Current phase: **01, Foundation and Architecture**. Built and tested, awaiting owner verification.
- User verified phases: none.
- Branch: `feature/phase-01-foundation`, local only.
- Test results: 57 unit, integration and security tests and 6 browser tests pass.

## Waiting on the owner

- Verify Phase 01.
- Apply `0001_core_foundation` manually and confirm it. See [DATABASE.md](../databases/DATABASE.md).

## Open questions

- System Settings (section 8) and the Dashboard (module 1) have no phase in the roadmap. Suggestion: start System Settings in Phase 03, once administrators exist, and the Dashboard in Phase 04.

## Known limitations

- No login, so the app must stay on this machine.
- The status page is the only page.
- The backup command covers the local database only. It is not scheduled and does not copy files.
