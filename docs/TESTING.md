# Testing

The specs run with Vitest in jsdom, through the Angular CLI. `describe`, `it`, `expect` and `vi` are global, so don't import them.

| Command | What it does |
|---|---|
| `npm test` | Runs the specs, and again after every change |
| `npm test -- --watch=false` | Runs them once |
| `npm test -- --watch=false --include="src/app/game/*.spec.ts"` | Runs only some of them |

## Where specs are

- **Next to their file.** `tile.ts` has `tile.spec.ts`. Every component and service has a spec.
- **`src/app/audit`** checks the whole repo: the design, the deployment, doc comments, links and names in documents.
- **`src/app/security`** checks the promises of [SECURITY.md](SECURITY.md).
- **`src/styles`** has the specs of the tokens, of the contrast, and of the palette: `palette.spec.ts` checks that colour-blind players can tell the tile colours apart.

A name of a spec says what the thing does, as a sentence: `it("shows a message for 4 seconds")`.

## What a spec may not do

- **No network and no real timers.** Use the fakes below.
- **No layout.** jsdom draws nothing, so every box is empty. A spec that needs places gives them itself, with a spy on `getBoundingClientRect`. `game-sounds.service.spec.ts` shows how.
- **No import of `node:fs`.** It doesn't compile here. Use the helpers for files.

## The fakes

They are in `src/app/shared/testing`. The app must never import that folder.

| What | Fake | How to use it |
|---|---|---|
| The connection, for a page | `FakeGameSocket` | `{ provide: GameSocket, useValue: socket }`. Play the server with `receive`, `arrange`, `drop` and `refuse`, and read `sent`. The tables of the `arrange` messages are in `arranged` instead, because a timer sends them |
| The WebSocket, for `GameSocket` itself | `FakeWebSocket` | Return one from `WEB_SOCKET_FACTORY`. Call `onopen`, `receive` and `onclose` |
| The timers of `GameSocket` | `FakeClock` | `{ provide: SOCKET_CLOCK, useValue: clock }`, then `clock.advance(500)` |
| Animations | `FakeAnimator` | `{ provide: ANIMATOR, useValue: animator }`. It records in `all`, and `finishAll` ends them |
| Sound | `FakeAudioEngine` | `{ provide: AudioEngine, useValue: engine }`. Set its `state` to `"running"`, and read `names` |
| Confetti | `FakeConfettiCanvas` | `{ provide: ConfettiCanvas, useValue: canvas }`, then read `calls` and `drawn` |
| Frames | `FakeFrames` | `{ provide: FRAMES, useValue: frames.source }`, then `frames.run(16)` |
| What a screen reader hears | `FakeWait` | Put `speech.provider` in the providers, call `speech.listen()`, and read `speech.heard()` |
| `<dialog>` | `fakeDialog()` | Call it in `beforeEach`. jsdom has no `showModal` |
| `localStorage` | `fakeStorage()` | `vi.stubGlobal("localStorage", fakeStorage())`, and `vi.unstubAllGlobals()` in `afterEach` |

Two more storages have a token of their own: `PLAYER_STORAGE` for the player and `RACK_STORAGE` for the order of the rack. Both are functions that return the storage, because reading it can throw.

For other timers, use the ones of Vitest. Fake only what the spec needs, and give the real ones back:

```ts
beforeEach(() => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
	vi.useRealTimers();
});
```

### An example

```ts
it("shakes an element", () => {
	const animator = new FakeAnimator();
	TestBed.configureTestingModule({
		providers: [{ provide: ANIMATOR, useValue: animator }],
	});
	TestBed.inject(MotionService).shake(document.body);
	expect(animator.running.length).toBe(1);
});
```

## Messages of the server

The JSON examples in [PROTOCOL.md](PROTOCOL.md) are test data. Both repos read them, so a mismatch fails a spec.

- `protocolExamples()` gives all of them by name, parsed.
- `waitingExample()`, `playingExample()` and `finishedExample()` give the three `state` messages. In them I am on seat 1.
- `seat(index, name, more)` makes one taken seat.

Copy an example and change what the case is about:

```ts
const example = await playingExample();
const theirTurn = { ...example, game: { ...example.game!, turn_seat: 0 } };
```

## Reading files

`src/app/shared/testing/files.ts` has helpers for a spec that checks a file of the repo. Paths start at the root of the repo.

| Helper | What it does |
|---|---|
| `readText(path)` | Reads a text file |
| `listFiles(dir)` | Lists every file under a folder. Don't use it on `.`: it would walk through `node_modules` |
| `listMarkdown()` | Lists every Markdown file of the repo, without packages and hidden folders except `.github` |
| `pathExists(path)` | Whether a file or folder is there. Upper and lower case count |
| `runScript(path, globals)` | Runs a script as a page would, with only these globals |
| `runShell(path, env)` | Sources a script with `sh`, and gives its status, its errors and what it exported |

Three more are for the styles: `readTokens(selector)` in `tokens.ts` gives the variables of `_tokens.css`, `contrast(a, b)` in `contrast.ts` compares two colours, and `seenDifference(a, b, as)` in `color-vision.ts` says how different they look to someone with a colour blindness, such as `"deuteranopia"`.

## The image

`nginx.spec.ts` fills in the nginx template with the real script and reads the result, but no spec starts nginx. That is what `docker/check-image.sh` is for. It needs Docker, and sends real requests to a built image:

```sh
docker build -t rummi-q-client:check .
sh docker/check-image.sh rummi-q-client:check
```

GitHub runs it for every pull request.

## How to add a case

Many specs are tables. Add a row, and it is a case of its own. This one is from `src/app/game/melds.spec.ts`, with the name, the tiles and the value:

```ts
it.each<[string, string, number]>([
	["three in a row", "r05a r06a r07a", 18],
	["mixed copies", "r07a r08a r09b", 24],
])("run: %s", (_, tiles, value) => {
	expect(classify(meld(tiles))).toEqual({ kind: "run", value });
});
```

Tile ids are explained in [RULES.md](RULES.md): `r05a` is one of the two red 5s, and `j1` is a joker.

## The specs of the documents

- **`doc-comments.spec.ts`** fails on an exported function, class or const in `src/app` without a doc comment right above it or its decorator.
- **`doc-links.spec.ts`** fails on a relative link in a Markdown file to something that doesn't exist. It doesn't check the part after `#`.
- **`doc-names.spec.ts`** compares the table of shortcuts in the README with `SHORTCUTS`, and the headings in [COMPONENTS.md](COMPONENTS.md) with the classes in `src/app/shared`.

They can't read what a sentence says. When you change what the app does, read the documents again.
