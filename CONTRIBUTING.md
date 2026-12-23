# Contributing

## Setup

Use Node 22, as the checks on GitHub and the Docker image do.

1. Run `npm ci`. A fresh checkout has no `node_modules`.
2. Start the server from the repo `go-rummi-q-server`, on port 3000.
3. Run `npm start` and open `http://localhost:4200`.

Most of the work needs no server: the specs run without one, and `/dev/tiles` shows every tile.

Before your first change, read [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [DESIGN.md](docs/DESIGN.md).

## The checks

Both must pass:

```sh
npm test -- --watch=false
npm run build
```

GitHub runs them for every pull request. It also checks the format of `src` with Prettier, and builds the Docker image and tests it with `docker/check-image.sh`. On every push and once a week it looks for known holes in the packages that are shipped, with `npm audit --omit=dev --audit-level=high`. Don't silence that job: a finding needs an update. To check the format yourself, run `npx --yes prettier@3 --check src`.

The build fails when the first download is over 350 kB, or the CSS of one component is over 16 kB. Put shared styles in `src/styles`.

## Style

- **Angular:** standalone components, signals, `inject()`, `@if` and `@for`, and `ChangeDetectionStrategy.OnPush`.
- **TypeScript:** strict, without `any`. Never use `innerHTML` or `bypassSecurityTrust*`.
- **Format:** tabs and double quotes, as `.editorconfig` and Prettier say.
- **Styles:** use the variables of `src/styles/_tokens.css`. No raw colours or sizes in components.
- **Texts:** they are all in `src/app/shared/text.ts`, and follow "Words" in [DESIGN.md](docs/DESIGN.md).
- **Names of players:** show them with `rq-player-name` or `rq-message`. [SECURITY.md](docs/SECURITY.md) says why.
- **Storage:** every key starts with `rq-` or `rummi-q.`, or "Forget me on this device" can't remove it.
- **Doc comments:** every exported function, class and const has a short one that says what it is for.
- **Specs:** every component and service has one, without network and real timers. [TESTING.md](docs/TESTING.md) has the fakes.
- **Documents:** change them together with the code. A new shared component, directive or service needs a heading in [COMPONENTS.md](docs/COMPONENTS.md).

This repo is public: no secrets, personal paths or emails in code, tests or pull requests.

## No new packages

Don't add npm packages. `package.json` and `package-lock.json` change only when that is the task itself. Sounds, confetti, icons and dragging are all our own code.

## Documents that are shared with the server

[PROTOCOL.md](docs/PROTOCOL.md) and [RULES.md](docs/RULES.md) are not only ours. The server is built from the same text, and specs in both repos read the examples in the protocol.

So don't change them here alone. Agree on the change with those who work on `go-rummi-q-server` first, and then make the same change in both repos.
