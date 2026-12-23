# Rummi Q client

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)

The Angular client for Rummi Q, an original tile rummy game for 2 to 4 players. It is not affiliated with any other product. The server is in the repo `go-rummi-q-server`.

You can play against bots, or create a game and send its link to friends. The app works on phones, tablets and computers, and it can be installed. New to the game? Read [how to play](docs/PLAYING.md).

## Quick start

### Everything with Docker

1. Clone both repos side by side: this one as `client`, and `go-rummi-q-server` as `server`.
2. In `client`, run `docker compose up --build`.
3. Open `http://localhost:8080`.

This starts Redis, the server and the client. If the server is in another folder, set `SERVER_CONTEXT` to its path, such as `SERVER_CONTEXT=../go-rummi-q-server docker compose up --build`.

This is for your own computer. To put the game on the internet, follow the [deploy notes](docs/DEPLOY.md).

### For development

1. Start the server from `go-rummi-q-server`. `proxy.conf.json` sends every call to `/api` on to `http://localhost:3000`.
2. Run `npm ci` once.
3. Run `npm start` and open `http://localhost:4200`.

| Command | What it does |
|---|---|
| `npm ci` | Installs the packages |
| `npm start` | Runs the app at `http://localhost:4200` |
| `npm test -- --watch=false` | Runs the tests once |
| `npm run build` | Builds the app into `dist/` |

The build fails when the first download is over 350 kB, before compression.

While you develop, `/dev/tiles` shows every tile in every state. A production build doesn't have it.

## Features

- **Play with bots** with one press, or create a game, invite people with a link or a 6-character code, and fill free seats with bots.
- **Move tiles** by dragging them, by pressing them, or with the keyboard. Tiles that fit only one place in a meld go there by themselves.
- **Help in your turn:** the points of your first meld, what is wrong with a meld, a hint, undo, reset, and three ways to sort your rack.
- **Learn the game** with five short cards and with tips in your first game.
- **See what happens:** tiles travel to their places, a ring shows the time that is left, and sounds go along with the moves.
- **Lose the connection and go on.** The app connects again by itself, and your unfinished turn stays if it is still the same turn.
- **After the game:** the scores, a rematch, and a leaderboard.
- **For everyone:** screen reader texts, a visible focus, light and dark themes, larger tiles and reduced motion.

## Keyboard shortcuts

These work in a game. The menu of the game lists them too.

| Key | What it does |
|---|---|
| `D` | Draws a tile. If you have moved tiles, it asks first |
| `Enter` | Ends the turn |
| `Z` | Takes back the last move |
| `S` | Sorts the rack: by colour, then by number, then into sets |
| `H` | Shows a hint, unless the game has no hints |
| `Esc` | Clears the selection |

They do nothing while a dialog is open or a tile is dragged. When you went to a button or a tile with the keyboard, Enter presses that instead.

The keys that move tiles are in [how to play](docs/PLAYING.md#with-the-keyboard).

## Settings

They are behind the button at the top of the first screen, and in the menu of the game. They are kept in the browser.

- **Theme:** System, Light or Dark.
- **Sound:** on or off. It also turns vibration on and off, on devices that have it.
- **Motion:** On or Reduced. If your device asks for reduced motion, the app always follows that.
- **Tile size:** Auto or Larger.
- **Show first-game tips again.**
- **Change name.** This starts a new profile, so it can't be done during a game.
- **Forget me on this device.** This removes everything that the app stored in the browser. [Security](docs/SECURITY.md) says what it can't remove.

## Browser support

The repo has no browser list of its own, so the build uses the default of Angular. With the installed `@angular/build` 21.0.4 that is every browser version that is part of Baseline "widely available" on 2025-10-20: Chrome, Edge, Firefox and Safari, on computers and phones. This is what the build aims at, not a list of browsers that were tested.

Some extras depend on the browser and the device: vibration, the "Share invite" button, and the fade between screens. The game works without them. "Share invite" needs a device that is used by touch and a secure page (https, or localhost). Elsewhere the button copies the link, or shows it to copy by hand.

The app needs a connection. Even when it is installed, it doesn't work offline.

## Documents

For players:

- [How to play](docs/PLAYING.md): the game and its controls
- [Rules](docs/RULES.md): the exact rules

For developers:

- [Contributing](CONTRIBUTING.md): setup, checks and style
- [Architecture](docs/ARCHITECTURE.md): the folders, the flow of the data, motion and sound
- [Components](docs/COMPONENTS.md): every shared component, directive and service
- [Testing](docs/TESTING.md): how the specs work, and the fakes
- [Design](docs/DESIGN.md): how it looks, moves and sounds
- [Protocol](docs/PROTOCOL.md): the contract with the server
- [Security](docs/SECURITY.md): what the client protects and what it doesn't
- [Deploying](docs/DEPLOY.md): a VPS behind Cloudflare, step by step
- [Security audit](docs/AUDIT.md): what was checked before the first deployment, and what is left open
- [Changelog](CHANGELOG.md): what each version brought
- [CLAUDE.md](CLAUDE.md): layout and conventions, in short
