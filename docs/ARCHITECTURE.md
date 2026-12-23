# Architecture

How the client is built, and where to change it. The shared parts are listed one by one in [COMPONENTS.md](COMPONENTS.md).

It is an Angular 21 app with standalone components, signals and `OnPush` everywhere. There is no state library: the state is in signals of services.

## Folders

| Folder | What it owns |
|---|---|
| `src/app` | The root component, the providers (`app.config.ts`) and the addresses (`app.routes.ts`) |
| `src/app/pages` | One folder per screen, with everything that only this screen uses |
| `src/app/pages/room-shell` | The live connection that the lobby and the game share |
| `src/app/pages/game-page` | The game: its store, dragging, motion, sounds, keys and parts of the screen |
| `src/app/shared` | Components, directives and services for more than one screen |
| `src/app/shared/api` | The contract with the server: types, checks of messages, HTTP and the socket |
| `src/app/shared/text.ts` | Every text on the screen |
| `src/app/shared/testing` | Fakes and helpers for specs. The app never imports it |
| `src/app/game` | The rules, the turn and hints, as plain TypeScript without Angular |
| `src/app/audit` | Specs that check the whole repo: the design, the deployment and the documents |
| `src/app/security` | Specs that check the promises of [SECURITY.md](SECURITY.md) |
| `src/styles` | Tokens and global styles |
| `public` | Files that are served as they are: icons, the manifest and the theme script |
| `docker` | The nginx config, the script that fills in its trusted proxies, and the check of the image. [DEPLOY.md](DEPLOY.md) says how to run it |

`src/app/game` may use the texts and types of `shared`, but nothing from Angular. `shared` never imports from `pages`.

Components in `shared` have the prefix `rq-`, and those in `pages` have `app-`. The exceptions are `rq-drag-layer` and `rq-rolling-count`.

## The flow of the data

```mermaid
flowchart TD
	server["Server"] -->|"state message"| socket["GameSocket"]
	socket -->|"state()"| connection["RoomConnection"]
	connection -->|"state()"| store["GameStore"]
	store -->|"startDraft, refreshDraft"| draft["Draft"]
	draft -->|"check, meldBadges"| store
	store -->|"inputs"| parts["GameTable, TileRack, TurnControls"]
	parts -->|"presses"| store
	drag["DragService, KeyboardPlay"] -->|"place()"| store
	store -->|"dropTiles, undo, reset"| draft
	draft -->|"endTurn()"| message["toPlayMessage"]
	message -->|"GameSocket.send"| socket
	socket -->|"play message"| server
	server -->|"arranging message"| socket
	socket -->|"arranging()"| connection
	connection -->|"arranging()"| store
	store -->|"draft()"| sender["ArrangeSender"]
	sender -->|"arrange message"| socket
```

1. `GameSocket` holds the latest `state` message in a signal. The message is always the whole view of the player: there are no partial updates of the state. The only other message about a game is `arranging`, below.
2. `RoomConnection` passes it on when it belongs to the lobby in the address. It also knows why a lobby can't be opened. `RoomShell` provides both, so the lobby and the game use one connection, and it closes when the player leaves both screens.
3. `GameStore` joins the state with what only the client knows: the order of the rack, the selection and the turn that is being built.
4. That turn is a `Draft`. It is never changed in place: `dropTiles`, `splitMeld`, `undo` and `reset` return a new one. `check` says what stops it from ending.
5. `GamePage` gives the parts of the screen their inputs from the store and passes their outputs back. Those parts don't talk to the server.
6. `endTurn` sends the whole table with `toPlayMessage`. Until the server answers, the table can't be changed.

### A move while it is made

The players see each other's moves before they are final. That is only a picture: it never becomes part of the state.

- **Mine, to the others.** `ArrangeSender` follows the draft. 150 ms after the last change it sends the table with `toArrangeMessage`, with at least 250 ms between two messages. The last change always goes out, also one that brings the first table back. It sends nothing for the order of the rack, for the table that the others see already, without a connection, or while the server answers a `play` or a `draw`.
- **Theirs, to me.** `GameSocket.arranging` holds the latest `arranging` message, and every `state` clears it. `RoomConnection.arranging` passes it on only when it comes from the player on turn and that isn't me. `GameStore.table` then shows it instead of `game.table`, and `GameStore.placing` says which tiles aren't final.
- **Everything else uses the real state.** Whoever needs to know what the table is, and not what it looks like, reads `state().game.table`.

### What can surprise you about the connection

- **Older states are ignored.** Each state has a `version`, and one with a lower version than the known one is dropped.
- **`send` can drop a message.** It sends only while the status is `open`, and nothing is kept for later.
- **A refused `arrange` is silent.** An error doesn't say which message it is about, so `GameSocket` looks at the last action it sent. After an `arrange`, a `not_your_turn` or a `bad_request` isn't reported. After such a `bad_request` it also sends no more of them until it connects again, because an older server doesn't know the message.
- **It connects again by itself,** after about 0.5, 1, 2, 4 and then every 8 seconds, with some randomness. The waits start again only when a state arrives, not when the socket opens.
- **Some errors are final:** `unauthorized`, `not_found`, `lobby_full` and `game_in_progress`. After them the socket closes and doesn't try again.
- **The state stays** while it reconnects and after `close()`. Look at `status` to know if it is current.
- **After `leave`, call `close()`.** Otherwise a reconnect can take a seat again.
- **A draft can survive a reconnect.** `refreshDraft` keeps the moves if the table and the rack are still those that the turn started from.
- **A message that breaks the protocol is refused.** `message-guards.ts` checks every message, and the screen stays as it was.

## Why the rules are here too

The server decides every move, seat and score. `src/app/game` mirrors the rules for one reason: feedback at once. It shows what is wrong with a meld, counts the first 30 points, finds the place where a tile fits and looks for a hint, all without asking the server.

So the client never treats its own check as the last word. The server checks the `play` message again. When it refuses, `TurnNews` shows its message as a toast, and `GameMotion` shakes the melds. The draft stays, so the player can repair it.

[RULES.md](RULES.md) is the source for both sides. If the client and the server disagree, the client is wrong.

## Dragging, motion and sound

Four parts work together on the game page.

1. **`DragService`** follows the pointer. The `rqDraggable` directive registers tiles, and `rqDropZone` registers the places that take them. The real tile stays where it is: `rq-drag-layer` shows copies at the pointer. A meld takes a drop in a band around its tiles, which `meldPlaces` works out, and free space on the table means a new meld. On a drop the service calls `GameStore.place`.
2. **`GameMotion`** turns changes into motion. The store runs each of the player's changes through the function that `GameMotion` gave to `wrapChanges`. For a new state of the server, `cuesFor` compares it with the last one and says what happened: a deal, a draw, a play or a new turn. For the steps of another player, `tableChange` compares the table that was shown with the new one. What comes flies from their pill, and what goes flies back to it.
3. **`MotionService`** does the FLIP. `flip` measures the elements, runs the change, and after the next render measures again. Then each element moves from its old box to its new one with `transform`. After a drop, `GameMotion.release` gives the box at the pointer as the start.
4. **`GameSounds`** decides which sound belongs to what. `GameMotion` tells it when a tile lands, so a drop is heard when it is seen. `SoundService` plays the notes and vibrates.

`KeyboardPlay` drops tiles through the same `GameStore.place`, and shows the place with `DragService.carry`. It works only in the player's turn, and can't move tiles inside the rack.

### How elements are found

- `data-motion-key` names an element that can move. The name must stay the same when Angular makes a new element, so a tile uses its id.
- `data-motion-zone` names an area. An element that goes to another zone is shown by a copy over the page, because a list that scrolls would cut it off.
- `data-motion-place` names a place that tiles come from or go to, such as the pool.

### Reduced motion

`MotionService.reduced` is true when the system or the player asks for it. The service then puts `data-motion="reduced"` on `<html>` for the styles, and:

- a tile that would fly to another zone fades in at its place in 120 ms;
- a tile that would slide is simply there;
- nothing shakes, and there is no confetti;
- a dragged tile still follows the pointer, but doesn't tilt.

The end of a move is still told, at once, so the sounds stay the same.

## How to add a screen

1. Make a folder in `src/app/pages` with the component and its spec.
2. Put its title in `TEXT.titles` and its other texts in a group of their own, in `src/app/shared/text.ts`. A spec fails on words in a template.
3. Add the route to `src/app/app.routes.ts`, with `loadComponent` and before the `**` route. The page is then not in the first download.
4. Add its address to `src/app/app.routes.spec.ts`.
5. If it has an accent button, add the file to `ACCENTS` in `src/app/audit/design.spec.ts`, with when it shows.

## How to add a sound

1. Add its name to `SoundName` and its notes to `SOUNDS`, in `src/app/shared/sound/sounds.ts`. Keep it shorter than a second.
2. If it should also be felt, add a pattern to `PATTERNS` in `src/app/shared/sound/haptics.ts`.
3. Play it in `src/app/pages/game-page/game-sounds.service.ts`. If it belongs to a new moment of the motion, add that to `MotionMoment` in `src/app/pages/game-page/motion/game-motion.ts` first.
4. Add cases to `sounds.spec.ts` and `game-sounds.service.spec.ts`, and describe it under "Sound" in [DESIGN.md](DESIGN.md).

## How to add an animation

First see if CSS is enough. It is for anything that stays in its place.

**In CSS:** use the durations and easings of `src/styles/_tokens.css`, and animate only `transform` and `opacity`. Write the reduced version twice: for `@media (prefers-reduced-motion: reduce)` and for `[data-motion="reduced"]`. Specs check most of this.

**For something that moves to another place in the game:** give it a `data-motion-key`, and it moves with every change that goes through `GameMotion`. For something new that the server tells, add a `Cue` in `src/app/pages/game-page/motion/game-cues.ts` and handle it in `GameMotion.show`.

**For anything else in TypeScript:** inject `ANIMATOR` and `MotionService`, and don't start when `reduced()` is true. The durations are in `src/app/shared/motion/motion-tokens.ts`, because the Web Animations API can't read CSS variables. `TileStack` is a small example.

Test it with the `FakeAnimator` of [TESTING.md](TESTING.md).
