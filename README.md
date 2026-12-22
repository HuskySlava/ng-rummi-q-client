# Rummi Q client

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)

The Angular client for Rummi Q, an original tile rummy game for 2 to 4 players. It is not affiliated with any other product. The server is in the repo `go-rummi-q-server`.

You can play against bots, or create a game and send its link to friends. The app works on phones, tablets and computers, and it can be installed.

## Run everything with Docker

1. Clone both repos side by side: this one as `client`, and `go-rummi-q-server` as `server`.
2. In `client`, run `docker compose up --build`.
3. Open `http://localhost:8080`.

This starts Redis, the server and the client. If the server is in another folder, set `SERVER_CONTEXT` to its path, such as `SERVER_CONTEXT=../go-rummi-q-server docker compose up --build`.

## Run it for development

1. Start the server from `go-rummi-q-server`. The client expects it at `http://localhost:3000`, as `proxy.conf.json` says.
2. Run `npm ci` once.
3. Run `npm start` and open `http://localhost:4200`.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Installs the packages |
| `npm start` | Runs the app at `http://localhost:4200` |
| `npm test -- --watch=false` | Runs the tests once |
| `npm run build` | Builds the app into `dist/` |

The build fails when the first download is over 350 kB, before compression.

While you develop, `/dev/tiles` shows every tile in every state. A production build doesn't have it.

## Keys

| Key | What it does |
|---|---|
| Tab | Goes to the top bar, the table, the rack and the actions |
| Arrow keys, Home, End | Move between tiles, or move the place where a picked up tile will land |
| Space | Picks a tile up, and drops it |
| Shift + Space | Selects more tiles |
| Shift + Enter | Offers to split a meld before a tile |
| D | Draw |
| Enter | End turn |
| Z | Undo |
| S | Sort |
| H | Hint |
| Esc | Cancels, or clears the selection |

## Settings

Theme, sound, motion, tile size, the tips of the first game, a new name, and "Forget me on this device". They are kept in the browser. Motion also follows the setting of the system.

## Code

| Folder | What is in it |
|---|---|
| `src/app/pages` | One folder per screen |
| `src/app/shared` | What more than one screen uses |
| `src/app/shared/text.ts` | Every text on the screen |
| `src/app/game` | The rules and the turn, without Angular |
| `src/app/audit` | Checks that the code follows the design |
| `src/styles` | Tokens and global styles |

## Docs

- [Design](docs/DESIGN.md): how it looks, moves and sounds
- [Rules](docs/RULES.md): the rules of the game
- [Protocol](docs/PROTOCOL.md): the contract with the server
- [Security](docs/SECURITY.md): what the client protects and what it doesn't
- [CLAUDE.md](CLAUDE.md): layout and conventions of this repo
