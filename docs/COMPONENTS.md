# Shared components, directives and services

Everything in `src/app/shared` that Angular creates. A spec checks that each one has a heading here.

- An input with a default can be left out. "Required" means that it can't.
- "Flag" means a boolean input that can be written as a bare attribute, such as `faceDown`.
- Texts in the examples are short. In the app they come from `src/app/shared/text.ts`.

## Components

### `Avatar`

`rq-avatar`, in `ui/avatar/avatar.ts`. A round picture of a player: the first letter of the name in the colour of the seat. It is hidden from screen readers, so the name must be next to it. The CSS variable `--avatar-w` sets the size.

| Input | Type | Default |
|---|---|---|
| `name` | `string` | Required |
| `seat` | `number`, from 0 to 3 | Required |

```html
<rq-avatar [name]="player.name" [seat]="player.seat" />
```

### `Choice`

`rq-choice`, in `ui/choice/choice.ts`. A segmented control: lets the player pick one of a few answers, side by side in one track. The answers are texts or numbers, and all have the same width. Four of them are two by two on a small screen. Native radio inputs are inside, unseen, so the arrow keys work. Home and End pick the first and the last answer.

| Input | Type | Default |
|---|---|---|
| `legend` | `string` | Required |
| `name` | `string`, another one for every choice on the page | Required |
| `options` | `readonly ChoiceOption<T>[]`, each with `value` and `label` | Required |
| `value` | `T`, a `string` or a `number` | Required |
| `disabled` | Flag. Another answer can't be picked now | `false` |

| Output | Gives |
|---|---|
| `valueChange` | `T`, the new answer |

```html
<rq-choice
	legend="Theme"
	name="theme"
	[options]="themes"
	[value]="theme.theme()"
	(valueChange)="theme.set($event)"
/>
```

### `ConfirmDialog`

`rq-confirm-dialog`, in `ui/confirm-dialog/confirm-dialog.ts`. Asks before something that can't be taken back. It is open as long as it is on the page, so the parent takes it away after either answer. The "no" button has the focus.

| Input | Type | Default |
|---|---|---|
| `question` | `string` | Required |
| `yesLabel` | `string` | Required |
| `noLabel` | `string` | Required |

| Output | Gives |
|---|---|
| `answer` | `boolean`. Escape gives `false` |

```html
@if (asking()) {
	<rq-confirm-dialog
		question="Take your tiles back and draw?"
		yesLabel="Take back and draw"
		noLabel="Keep playing"
		(answer)="answer($event)"
	/>
}
```

### `EmptyState`

`rq-empty-state`, in `ui/empty-state/empty-state.ts`. Says why there is nothing to see, with one accent button to do something about it.

| Input | Type | Default |
|---|---|---|
| `heading` | `string` | Required |
| `actionLabel` | `string` | Required |
| `text` | `string` | `""` |
| `inPage` | Flag. For a part of a page that has its own title: the heading is an `h2` and not an `h1` | `false` |
| `takeFocus` | Flag. The heading takes the focus when it comes | `false` |

| Output | Gives |
|---|---|
| `action` | Nothing. The button was pressed |

```html
<rq-empty-state
	takeFocus
	heading="This game is full."
	actionLabel="Back to start"
	(action)="goHome()"
/>
```

### `HowIllustration`

`rq-how-illustration`, in `how-to-play/how-illustration.ts`. The moving picture on a card of "How to play", made of real tiles. With reduced motion it shows the finished picture. It is hidden from screen readers, because the text of the card says the same.

| Input | Type | Default |
|---|---|---|
| `card` | `HowCard`, one of `HOW_CARDS` | Required |

```html
<rq-how-illustration [card]="card" />
```

### `HowToPlay`

`rq-how-to-play`, in `how-to-play/how-to-play.ts`. Teaches the game with five cards. The player steps through them with the buttons, the left and right arrow keys, or a swipe. It has no inputs and no outputs.

```html
<rq-how-to-play />
```

### `Icon`

`rq-icon`, in `ui/icon/icon.ts`. Draws one icon in the colour of the text around it. It is hidden from screen readers, so the button around it must have words. The icons are in `ui/icon/icons.ts`.

| Input | Type | Default |
|---|---|---|
| `name` | `IconName` | Required |
| `size` | `number`, in px | `24` |
| `draws` | Flag. The line is drawn from its start when it comes | `false` |

```html
<button type="button" class="btn"><rq-icon name="undo" [size]="16" />Undo</button>
```

### `Logo`

`rq-logo`, in `ui/logo/logo.ts`. The name of the game with a small tile at its end. It takes the font size around it. It has no inputs and no outputs.

```html
<h1><rq-logo /></h1>
```

### `MessageText`

`rq-message`, in `ui/message/message.ts`. Shows a `Message`: a text, or a list of texts and names. Every name in it is shown with `rq-player-name`.

| Input | Type | Default |
|---|---|---|
| `message` | `Message` | Required |

```html
<rq-message [message]="['Waiting for ', { name: player.name }]" />
```

### `PlayerName`

`rq-player-name`, in `ui/player-name/player-name.ts`. The name of a player, safe to show: it can't change the direction of the text around it, and it ends with an ellipsis when it is too long. Use it for every name, as [SECURITY.md](SECURITY.md) says.

| Input | Type | Default |
|---|---|---|
| `name` | `string`, as the server sent it | Required |

```html
<rq-player-name [name]="player.name" />
```

### `SettingsSheet`

`rq-settings-sheet`, in `settings/settings-sheet.ts`. All settings in one sheet. Each one works at once and is remembered. It is open as long as it is on the page.

| Input | Type | Default |
|---|---|---|
| `inGame` | Flag. The player has a seat, so the name can't be changed | `false` |

| Output | Gives |
|---|---|
| `dismiss` | Nothing. The player wants to close it |
| `renamed` | Nothing. There is a new profile with another name |

```html
@if (settingsOpen()) {
	<rq-settings-sheet (dismiss)="settingsOpen.set(false)" />
}
```

### `Sheet`

`rq-sheet`, in `ui/sheet/sheet.ts`. A sheet from the bottom with a title and a close button, around the content of the parent. It is open as long as it is on the page. Escape and a click beside it also want to close it.

| Input | Type | Default |
|---|---|---|
| `heading` | `string` | Required |

| Output | Gives |
|---|---|
| `dismiss` | Nothing. The parent must take the sheet off the page |

```html
@if (open()) {
	<rq-sheet heading="How to play" (dismiss)="open.set(false)">
		<rq-how-to-play />
	</rq-sheet>
}
```

### `SoundButton`

`rq-sound-button`, in `sound/sound-button/sound-button.ts`. A switch that turns sound and vibration on and off, in the look of `Choice`. It has no inputs and no outputs: it uses `SoundService`. The look of a switch is in `src/styles/_switch.css`, and the welcome page uses it for the hints and the tile counts too.

```html
<rq-sound-button />
```

### `Tile`

`rq-tile`, in `ui/tile/tile.ts`. Draws one tile, with its spoken name. It only shows: the parent owns presses, focus and dragging. Everything scales with the CSS variable `--tile-w`.

| Input | Type | Default |
|---|---|---|
| `tile` | `TileId`. It can be left out when the tile is face down | `""` |
| `state` | `"rest"`, `"selected"`, `"invalid"`, `"played"`, or `"placing"` for a tile that another player can still take back | `"rest"` |
| `hinted` | `boolean`. The tile rises and glows | `false` |
| `faceDown` | Flag. Hides what the tile is, also from the DOM | `false` |
| `size` | `"s"`, `"m"` or `"l"`: 36, 44 or 56 px wide | None: it inherits `--tile-w` |

An unknown tile id throws an error.

```html
<rq-tile tile="r07a" state="selected" />
<rq-tile faceDown size="s" />
```

### `TileStack`

`rq-tile-stack`, in `ui/tile-stack/tile-stack.ts`. A small fan of up to three tiles that are face down, with a count. The game uses it for the pool.

| Input | Type | Default |
|---|---|---|
| `count` | `number` | Required |
| `dips` | Flag. The fan dips when the count goes down | `false` |

```html
<rq-tile-stack dips [count]="pool()" />
```

### `TimerRing`

`rq-timer-ring`, in `timer-ring/timer-ring.ts`. A ring that drains with the time of a turn. It lies around its parent, which needs a CSS `position`, and the radius of its corners in the CSS variable `--pill-r`. Screen readers don't hear of it.

| Input | Type | Default |
|---|---|---|
| `fraction` | `number`, from 1 down to 0 | Required |
| `urgent` | `boolean`. The ring is in the colour for problems | `false` |

```html
<rq-timer-ring [fraction]="time.fraction" [urgent]="time.urgent" />
```

### `Toast`

`rq-toast`, in `ui/toast/toast.ts`. Shows the message of `ToastService` over the page. A press takes it away. It has no inputs and no outputs, and it is in the app once, in `app.html`.

```html
<rq-toast />
```

## Directives

### `LongPress`

`[rqLongPress]`, in `long-press.ts`. Tells when a finger stays on an element for 450 ms. It ignores a mouse, and a finger that moves more than 8 px. The click that a browser adds to a long press doesn't reach the element. It has no inputs.

| Output | Gives |
|---|---|
| `longPress` | `PointerEvent`, the one that began the press |

```html
<button type="button" rqLongPress (longPress)="select()">…</button>
```

### `Modal`

`dialog[rqModal]`, in `a11y/modal.ts`. Makes a `<dialog>` modal for as long as it is on the page. It keeps the focus inside, holds the live region, and gives the focus back at the end. It has no inputs. `Sheet` and `ConfirmDialog` use it: try those first.

| Output | Gives |
|---|---|
| `opened` | Nothing. The dialog is open |
| `dismiss` | Nothing. The player wants to close it, and the parent must take it off the page |

```html
@if (open()) {
	<dialog rqModal aria-labelledby="title" (dismiss)="open.set(false)">
		<h2 id="title">Menu</h2>
	</dialog>
}
```

### `RovingFocus`

`[rqRovingFocus]`, in `a11y/roving-focus.ts`. Makes all elements with `data-tile` inside it one stop for Tab, and lets the arrow keys, Home and End move between them. When a tile goes, its neighbour gets the focus. It has no outputs. `focus()` focuses the current tile.

| Input | Type | Default |
|---|---|---|
| `rqRovingFocus` | `string`, the selector of what holds one row. With `""` the rows are read from where the tiles are | Required |

```html
<div role="application" aria-label="Melds" rqRovingFocus=".meld">…</div>
```

## Services

All of them are provided in the root, except `ForgetDevice`. The game page has more services of its own, which [ARCHITECTURE.md](ARCHITECTURE.md) describes. `RoomShell` provides its own `GameSocket`, so that it closes with the page.

### Server and player

### `GameSocket`

In `api/game-socket.ts`. The live connection to one lobby. It says `hello`, sends a `ping` every 20 seconds, and connects again after a drop.

| Member | What it is |
|---|---|
| `status()` | `"connecting"`, `"open"`, `"reconnecting"` or `"closed"` |
| `state()` | The latest `StateMessage`, or `null` |
| `arranging()` | The latest `ArrangingMessage`: the table while another player moves tiles. `null` after every `state` |
| `lastError()` | The latest error with a `count`, or `null`. Without the refusals of an `arrange` |
| `drops()` | Goes up when the connection is lost, and with every new try that fails |
| `refused()` | How many messages of the server broke the protocol |
| `connect(code)` | Connects to a lobby, instead of the current one |
| `send(message)` | Sends an action. It is dropped unless `status()` is `"open"` |
| `close()` | Disconnects and stops trying |

```ts
const socket = inject(GameSocket);
socket.connect("K7QM2P");
socket.send({ type: "ready", ready: true });
```

### `LobbyApi`

In `api/lobby-api.ts`. The HTTP calls about lobbies and the leaderboard. Every method returns a promise that rejects with an `ApiError`.

| Member | What it does |
|---|---|
| `createLobby(turnSeconds, hints, tileCounts)` | Creates a lobby and gives its code. Needs a player |
| `lobbyInfo(code)` | Looks a lobby up |
| `health()` | Asks whether the server is there |
| `leaderboard()` | Gets the best players |

```ts
const { code } = await inject(LobbyApi).createLobby(60, true, true);
```

### `SessionService`

In `api/session.service.ts`. Knows who the player is, remembers it, and checks a saved player when the app starts.

| Member | What it is |
|---|---|
| `player()` | The player with their token, or `null` |
| `ensurePlayer(name)` | Gives the player, and creates one when there is none. An existing player keeps their name |
| `replacePlayer(name)` | Creates a new player and takes them instead of the old one |
| `forget()` | Forgets the player on this device. The server is not told |

```ts
const player = await inject(SessionService).ensurePlayer("Ada");
```

### `LastGame`

In `services/last-game.service.ts`. Remembers the last lobby and its status, also after a reload. That tells a game that ended while the player was away from one that never was.

| Member | What it does |
|---|---|
| `statusOf(code)` | The last status of this lobby, or `null` when it wasn't the last one |
| `save(code, status)` | Remembers a lobby instead of the one before |
| `clear()` | Forgets it |

```ts
const ended = inject(LastGame).statusOf(code) === "playing";
```

### `ForgetDevice`

In `settings/forget-device.ts`. Leaves the lobby, removes everything that the app stored in the browser, and starts the app again. A component must provide it, so that it gets the socket of its own page.

| Member | What it does |
|---|---|
| `run()` | Does it at once, without asking |

```ts
@Component({ providers: [ForgetDevice], … })
export class SettingsSheet {
	private readonly device = inject(ForgetDevice);
}
```

### `OnlineService`

In `connection/online.service.ts`. Knows whether the device has a network. That says nothing about the server.

| Member | What it is |
|---|---|
| `online()` | `false` while the browser says that there is no network |

```ts
const offline = computed(() => !this.network.online());
```

### Settings and layout

### `SettingsService`

In `services/settings.service.ts`. Holds the settings for motion, sound, the size of the tiles, and the time per turn, the hints and the tile counts of a new game, and remembers them.

| Member | What it is |
|---|---|
| `motion()`, `setMotion(motion)` | `"on"` or `"off"`. To know if things may move, ask `MotionService.reduced` |
| `sound()`, `setSound(sound)` | `boolean` |
| `tileSize()`, `setTileSize(tileSize)` | `"auto"` or `"larger"` |
| `turnSeconds()`, `setTurnSeconds(turnSeconds)` | One of `TURN_TIMES`: `30`, `60`, `120`, or `0` for no timer. The welcome page shows it, not the settings sheet |
| `hints()`, `setHints(hints)` | `boolean`. Also on the welcome page only |
| `tileCounts()`, `setTileCounts(tileCounts)` | `boolean`. Also on the welcome page only |

```ts
inject(SettingsService).setTileSize("larger");
```

### `ThemeService`

In `theme/theme-service.ts`. Holds the theme, remembers it, and sets `data-theme` on `<html>`.

| Member | What it is |
|---|---|
| `theme()` | `"system"`, `"light"` or `"dark"` |
| `set(theme)` | Changes the theme now and remembers it |

```ts
inject(ThemeService).set("dark");
```

### `LayoutService`

In `layout/layout.service.ts`. Tells the shape of the screen and whether it takes touch, where CSS isn't enough.

| Member | What it is |
|---|---|
| `compact()` | Whether the screen is less than 600 px wide |
| `narrow()` | Whether the screen is less than 400 px wide |
| `orientation()` | `"portrait"` or `"landscape"` |
| `touch()` | Whether the device has a touch screen, also next to a mouse |
| `touchFirst()` | Whether a finger is the main pointer, as on a phone or a tablet |

```ts
const columns = computed(() => (this.layout.compact() ? 1 : 2));
```

### `ShareService`

In `share/share.service.ts`. Gives something to other apps, with the share sheet of the system or with the clipboard. Only this service uses those parts of `navigator`. Both need a secure page. Specs provide `FakeShare` from `testing/fake-share.ts` for it.

| Member | What it does |
|---|---|
| `canShare(data)` | Whether to offer the share sheet for this data. Only on a device that is used by touch |
| `share(data)` | Opens the share sheet, and gives `"shared"`, `"closed"` or `"failed"`. Call it right in a press |
| `copy(text)` | Copies a text, and gives whether that worked |

```ts
const copied = await inject(ShareService).copy(link);
```

### `Coach`

In `coach/coach-service.ts`. Knows which tip of the first game helps now, and remembers which ones are done. The game page tells it what happens and shows the tip.

| Member | What it is |
|---|---|
| `tip()` | `"drag"`, `"thirty"`, `"seam"`, `"end"` or `null` |
| `follow(state, draft)` | Tells it a new state or a change of the turn. `null` for both when the page goes |
| `shown(tip)` | The tip is on the screen now. Returns whether that is new in this turn |
| `gotIt()` | The current tip is done |
| `skip()` | Ends the tips for good |
| `restart()` | Starts all tips again |

```ts
inject(Coach).restart();
```

### `PreloadWhenIdle`

In `preload-when-idle.ts`. The preloading strategy of the router: it loads the other screens when the browser is idle. Nothing calls it directly.

```ts
provideRouter(routes, withPreloading(PreloadWhenIdle));
```

### Speech and messages

### `AnnounceService`

In `a11y/announce.service.ts`. Tells a screen reader what happens, through the only live region of the app. Messages that come within 100 ms are read together.

| Member | What it is |
|---|---|
| `say(message)` | Reads a `Message` out |
| `dialogOpen()` | Whether a dialog is open |
| `setHome(element)` | Sets where the region is while no dialog is open. Only `App` calls it |
| `enter(dialog)`, `leave(dialog)` | A dialog opened or closed. Only `Modal` calls them |

```ts
inject(AnnounceService).say("Your turn.");
```

### `ToastService`

In `ui/toast/toast.service.ts`. Shows a short message for 4 seconds. There is at most one, and it is also read out.

| Member | What it is |
|---|---|
| `toast()` | What is shown now, with an `id` and a `text`, or `null` |
| `show(text, options)` | Shows a `Message`. With `{ silent: true }` it isn't read out |
| `dismiss()` | Takes it away at once |

```ts
inject(ToastService).show("Tips are on again.");
```

### `PageTitle`

In `a11y/page-title.ts`. The title strategy of the router. It makes titles such as "Leaderboard · Rummi Q" and reads a new one out. Nothing calls it directly.

```ts
{ provide: TitleStrategy, useExisting: PageTitle }
```

### Motion

### `MotionService`

In `motion/motion.service.ts`. Lets elements move from where they were to where they are (FLIP), and knows about reduced motion.

| Member | What it is |
|---|---|
| `reduced()` | Whether to fade instead of travel: the system or the player asks for it |
| `systemReduced()` | Whether the device asks for it |
| `flip(elements, change, items)` | Runs a change, and then moves every element to its new place. `items` can say what is special about some of them |
| `fly(from, to, options)` | Lets a copy fly between two places and fade out |
| `shake(element)` | Shakes an element that is wrong |
| `boxOf(key)` | Where a moving element is seen now, or `null` when it rests |
| `finish(key)` | Puts a moving element at its place at once |
| `cancelAll()` | Stops everything, for a screen that goes |

```ts
const elements = () => new Map([["r07a", tileElement]]);
inject(MotionService).flip(elements, () => this.order.set(next));
```

### `WebAnimator`

In `motion/animator.ts`. Runs animations with the Web Animations API. On a hidden page, and where that API is missing, an animation is over at once. Don't inject the class: inject the token `ANIMATOR`, which specs replace.

| Member | What it does |
|---|---|
| `animate(element, frames, options)` | Starts an animation, and gives a handle with `finished` and `cancel()` |

```ts
inject(ANIMATOR).animate(element, [{ opacity: 0 }, { opacity: 1 }], { duration: T_FAST });
```

### `ConfettiService`

In `confetti/confetti.service.ts`. Lets confetti in the four tile colours fall for 2.5 seconds. With reduced motion it does nothing.

| Member | What it does |
|---|---|
| `start()` | Starts it |
| `raise()` | Puts it above a dialog that just opened |
| `stop()` | Takes it away at once |

```ts
inject(ConfettiService).start();
```

### `ConfettiCanvas`

In `confetti/confetti-canvas.ts`. The abstract class for what confetti is drawn on: `open`, `raise`, `size`, `draw`, `frame` and `close`. Only `ConfettiService` uses it. Specs provide a fake for it.

```ts
{ provide: ConfettiCanvas, useValue: new FakeConfettiCanvas() }
```

### `BrowserConfettiCanvas`

In `confetti/confetti-canvas.ts`. The real `ConfettiCanvas`: a canvas over the whole page. It is what you get when you inject `ConfettiCanvas`.

```ts
const canvas = inject(ConfettiCanvas);
```

### Sound

### `SoundService`

In `sound/sound.service.ts`. Plays the sounds and vibrates with them, unless the player turned that off. Browsers allow sound only after the first press, so a sound before that is dropped.

| Member | What it is |
|---|---|
| `on()` | Whether the player wants sound and vibration |
| `play(name)` | Plays a `SoundName` now |
| `toggle()` | Turns sound and vibration on or off. Call it only for a press |
| `start()` | Waits for the first press. Only `app.config.ts` calls it |

```ts
inject(SoundService).play("drop");
```

### `AudioEngine`

In `sound/audio-engine.ts`. The abstract class for what plays notes: `state`, `now`, `open`, `suspend` and `play`. Only `SoundService` uses it. Specs provide a fake for it.

```ts
{ provide: AudioEngine, useValue: new FakeAudioEngine() }
```

### `WebAudioEngine`

In `sound/audio-engine.ts`. The real `AudioEngine`, with the Web Audio API. It is what you get when you inject `AudioEngine`. On a device without audio it is silent.

```ts
const engine = inject(AudioEngine);
```

### `Haptics`

In `sound/haptics.ts`. Vibrates the device, or does nothing where that isn't possible. It doesn't look at the settings, so use `SoundService.play` in the game.

| Member | What it does |
|---|---|
| `vibrate(pattern)` | Vibrates once |

```ts
inject(Haptics).vibrate(12);
```

### Time

### `ServerClock`

In `time/server-clock.ts`. The time as the server has it, from the `Date` header of its HTTP answers. Without such an answer it is the clock of the device.

| Member | What it does |
|---|---|
| `now()` | The time of the server, in ms since 1970 |
| `sync()` | Starts to use the latest answer. `now()` doesn't do that by itself, or the time could jump in a turn |
| `noteResponse(dateHeader)` | Takes the header of an answer. Only `serverTimeInterceptor` calls it |

```ts
const left = Date.parse(turnEndsAt) - inject(ServerClock).now();
```
