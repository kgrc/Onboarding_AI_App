# CLAUDE.md — Onboarding AI App

Agents read this file at the start of every session. Keep it accurate and short.
Owner: agent engineer. Review whenever the stack or commands change.

## 1. Project overview

- **What it is:** an employee onboarding app. New hires see their onboarding plan and tick off
  tasks; managers, IT and HR own some tasks.
- **Repo:** `kgrc/Onboarding_AI_App`. Stories are GitHub issues labelled `story`.

## 2. Tech stack

- **Runtime:** Node.js 22 (see `.nvmrc`), npm workspaces.
- **API (`apps/api`):** Express 5, TypeScript (ESM, `NodeNext`), Vitest + Supertest.
- **Web (`apps/web`):** React 19, Vite, TypeScript, Vitest + Testing Library (jsdom).
- **Data:** in-memory for now (`apps/api/src/data`). No database yet.

## 3. Commands

Run from the repo root. All must pass before handing off.

```bash
npm install            # first time, or after package.json changes (npm ci when a lockfile exists)
npm run typecheck      # TypeScript in both workspaces
npm test               # unit tests in both workspaces
npm run build          # production build of both workspaces
npm run check          # all three above, in order: the definition of done

npm test --workspace apps/api     # one workspace only
npm run dev:api                   # API on http://localhost:3001
npm run dev:web                   # web on http://localhost:5173, proxies /api to the API
```

## 4. Repository structure

```
apps/api/src/app.ts            createApp(): Express app, no listen (tests import this)
apps/api/src/server.ts         starts the server
apps/api/src/routes/           one router per area, mounted under /api/<area>
apps/api/src/data/             types and seed data
apps/api/test/                 API tests (Supertest against createApp())
apps/web/src/api.ts            all fetch calls to the API live here
apps/web/src/components/       presentational components
apps/web/src/App.tsx           page composition and state
apps/web/src/*.test.tsx        component tests next to the code
```

## 5. Coding conventions

- TypeScript strict mode everywhere; no `any` unless unavoidable and commented.
- API: ESM imports use the `.js` extension (`./app.js`), as `NodeNext` requires.
- API: validate request input in the route; return `{ "error": "..." }` with 400/404 on bad input.
- API: every endpoint lives under `/api/...`; add new areas as a router in `routes/`.
- Web: function components and hooks only; keep fetch calls in `src/api.ts`, not in components.
- Web: accessible markup (labels on inputs, `role="alert"` for errors) so tests query by role.
- Shared shapes: when an API type changes, update the matching type in `apps/web/src/api.ts`.
- Small, focused files; follow the patterns in the existing code over personal preference.

## 6. Testing standards

- Every acceptance criterion needs at least one test, plus one edge or error case.
- API: test through HTTP with Supertest against `createApp()`; each test creates its own app.
- Web: test behaviour the user sees with Testing Library (`findByRole`, `findByText`);
  mock `fetch` with `vi.stubGlobal`, never call a real server.
- Never delete, skip or weaken an existing test to make the build pass.

## 7. Git workflow

- Branches: `agent/story-<n>-<slug>` (created by the dev agent's worker) or `feature/<n>-<slug>`.
- `main` is protected: changes land through reviewed pull requests only.
- The dev agent does not commit or push; the worker does that after the agent finishes.

## 8. Do not touch without a human

- `.github/workflows/` and any CI configuration
- `.github/ISSUE_TEMPLATE/`
- `package.json` engines and workspace layout
- Adding a database, authentication or a new third-party service: escalate first.

## 9. Domain glossary

- **Onboarding task:** one item in a new hire's plan, with an owner and a status (`todo`/`done`).
- **Owner:** who must act on a task: `new-hire`, `manager`, `it` or `hr`.

## 10. Known gotchas

- The web app calls `/api/...` relative paths; in development Vite proxies them to port 3001.
- Task data resets when the API restarts (in-memory store).
