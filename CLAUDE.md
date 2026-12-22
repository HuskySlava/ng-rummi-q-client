# ng-rummi-q-client

Angular client for Rummi Q, an original tile rummy game for 2 to 4 players. The Go server is in the repo `go-rummi-q-server`.

## Read first
- `docs/DESIGN.md`: how it looks, moves and sounds. Follow it exactly.
- `docs/RULES.md`: the rules of the game.
- `docs/PROTOCOL.md`: the HTTP and WebSocket contract with the server. It is fixed: the server is built from the same text. Don't change message shapes or add fields.
- `docs/SECURITY.md`: what the client protects, and how to show names, use codes and store things.

## Layout
- `src/app/pages`: one folder per screen.
- `src/app/shared`: components, models and services used by more than one screen.
- `src/app/game`: the rules and the turn draft, as plain TypeScript with no Angular in it.
- `src/styles`: tokens and global styles.

## Commands
- `npm ci --prefer-offline --no-audit --no-fund` first: a fresh checkout has no `node_modules`.
- `npm test -- --watch=false` and `npm run build`. Both must pass.

## Rules
- Angular 21: standalone components, signals, `inject()`, `@if` / `@for`, `ChangeDetectionStrategy.OnPush`.
- **No new npm packages.** `package.json` and `package-lock.json` change only if the task says so.
- Strict TypeScript. No `any`, and no `innerHTML` or `bypassSecurityTrust*`.
- Styles use the CSS variables from `src/styles/_tokens.css`. No raw colours or sizes in components.
- The build fails if one component's CSS is over the budget in `angular.json`. Put shared styles in `src/styles`.
- Every component and service gets a spec file (Vitest, `describe` and `it` are global). Tests use fakes: no network and no real timers.
- A spec that must read a file from the repo (a doc, a stylesheet) uses `readText` and `listFiles` from `src/app/shared/testing/files.ts`. Never import `node:fs` directly: it doesn't compile here.
- Public functions, services and components get a short doc comment that says what they are for.
- The server decides. The client checks moves only to give fast feedback.
- Tabs for indentation, double quotes, as `.editorconfig` and Prettier say.
- Text on screen follows "Words" in `docs/DESIGN.md`.
- This repo is public: no secrets, personal paths or emails in code, tests or PR text.
