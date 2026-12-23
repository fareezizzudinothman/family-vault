# Coding Conventions

- TypeScript strict mode, ES modules, `.js` in relative imports. Prettier formats; ESLint must pass.
- File names: `thing.role.ts`, for example `health.routes.ts`.
- SQL: always `pool.query(text, values)`. Use `withTransaction()` when several writes belong together.
- Validate all input with Zod at the edge of the module.
- Success responses: `{ "data": ... }`. Errors: `{ "error": { "code", "message", "requestId" } }`.
- Throw `AppError` for expected failures. Its message is shown to users. Anything else becomes a generic 500.
- Never log personal data, request bodies or query strings.
- Frontend: build elements with `el()`. ESLint blocks `innerHTML`.
- Authorization is always decided on the backend.
- Comments explain why, not what.
- Git: one branch per phase, `feature/phase-NN-name`. Never push without the owner's request.
