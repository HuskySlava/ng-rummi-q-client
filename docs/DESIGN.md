# Rummi Q design

How the client looks, moves and sounds. Follow it exactly; when something isn't covered, choose the calmer, simpler option. The look is our own: don't copy the names, art, tile faces or layout of any existing product.

## Principles
1. **The tiles are the interface.** Chrome is quiet, so the tiles carry the colour.
2. **One thing at a time.** Each screen has one main action, and it is obvious.
3. **Everything moves from somewhere.** Nothing pops in or jumps. A tile travels from where it was to where it goes.
4. **Never colour alone.** Each tile colour also has its own mark.
5. **Fast.** Feedback within 100 ms of a touch.

## Tokens
All values live in `src/styles/_tokens.css` as CSS variables. Components use the variables, never raw values.

### Colour
| Token | Light | Dark |
|---|---|---|
| `--bg` | `#F2F2F4` | `#0E0E10` |
| `--surface` | `#FFFFFF` | `#1A1A1E` |
| `--surface-2` | `#E9E9ED` | `#25252B` |
| `--table` | `#E4E6EA` | `#15161A` |
| `--table-light` | `#EFF1F4` | `#1F2127` |
| `--table-edge` | `#C9CCD3` | `#2E3038` |
| `--shelf-edge` | `#FFFFFF` | `#3A3A43` |
| `--text` | `#111114` | `#F4F4F6` |
| `--text-2` | `#5C5C66` | `#A0A0AB` |
| `--line` | `#D6D6DC` | `#33333B` |
| `--accent` | `#0A60D8` | `#4C9BFF` |
| `--on-accent` | `#FFFFFF` | `#06121F` |
| `--good` | `#0A7640` | `#3DCB83` |
| `--bad` | `#C4262E` | `#FF6B6B` |
| `--tile-face` | `#FBF8F1` | `#EFEADF` |
| `--tile-edge` | `#857E6E` | `#BDB6A4` |
| `--tile-red` | `#C8102E` | `#C8102E` |
| `--tile-blue` | `#0B5FD6` | `#0B5FD6` |
| `--tile-black` | `#17171A` | `#17171A` |
| `--tile-orange` | `#C46E00` | `#C46E00` |
| `--tile-joker` | `#0A60D8` | `#0A60D8` |

The theme follows the system (`prefers-color-scheme`). A setting can force light or dark with `data-theme` on `<html>`. Tile faces stay light in both themes, so the numbers look the same.

The fourth tile colour is orange for everyone who plays. The server calls it purple, with the letter `p` in the tile ids; `src/app/game/tiles.ts` maps it, and nothing else in the client uses that name.

An avatar has the tile colour of its seat, with a letter in `--tile-face`. On orange the letter is `--tile-black`.

### Type
- Text: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- Tile numbers and headlines: `ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif`, weight 700.
- Sizes: 13, 15 (body), 17, 22, 28, 40 px. Line height 1.4 for text, 1.1 for headlines. The tokens are in `rem` (px / 16), so they follow the text size of the browser. The root has no font size of its own.
- No web fonts and no font files.

### Space, shape, depth
- Spacing steps: 4, 8, 12, 16, 24, 32, 48 px.
- Radius: 8 px controls, 16 px cards, 999 px pills.
- Shadows: `--shadow-1: 0 1px 2px rgb(0 0 0 / .12)`, `--shadow-2: 0 6px 16px rgb(0 0 0 / .16)`, `--shadow-3: 0 18px 40px rgb(0 0 0 / .28)` (a lifted tile, dialogs). `--shadow-up: 0 -6px 16px rgb(0 0 0 / .16)` falls upwards, from the rack shelf onto the table.

## The tile
- Ratio 3:4. Width from `--tile-w` (default 44 px; 36 px on small screens; 56 px on large ones). The setting "Larger" takes the next size up: 56 px, 44 px and 68 px. Radius 18% of the width.
- Face `--tile-face`, 1 px `--tile-edge` border, `--shadow-1`. A 2 px lighter inner line at the top gives it thickness.
- The number is centred in the upper five eighths, in the tile's colour, at 52% of the tile's width.
- Below the number is the colour mark, 22% of the width, in the same colour: **red = circle, blue = square, black = triangle, orange = diamond.**
- The joker has no number: an eight-point star in `--tile-joker`, and the word "joker" for screen readers.
- States: resting; hover (rises 2 px); selected (2 px `--accent` ring); dragging (scale 1.08, `--shadow-3`, tilts up to 4 degrees with speed); invalid (ring in `--bad`); just played (soft `--accent` glow that stays until I move a tile or the next move begins); not final (another player put it on the table and can still take it back: lifted by 4 px, with a soft 2 px outline in `--accent`; with reduced motion only the outline); face down (for other players: `--surface-2` with no number).

## Controls
- A choice between a few answers is a segmented control: one track in `--surface-2` with 4 px of padding, and the answers side by side in it, all of the same width. A thumb in `--surface` with `--shadow-1` lies under the chosen one. The 1 px border of the thumb in `--text-2` shows the choice where the two surfaces look alike.
- The corners of the thumb are 8 px, and those of the track 12 px. The words are in weight 600, in `--text-2`, and in `--text` when chosen. Each segment is at least 44 px high.
- The thumb glides to the new choice in `--t-base` with `--ease`. With reduced motion it is there at once.
- Four answers are two by two below 480 px, and on a screen of at most 500 px high, still in one track.
- The focus ring is around the segment. A disabled control is at half opacity, and keeps its thumb.
- On and off is a switch with the same track and thumb. The thumb is 32 px wide with an icon in it, on the left for off and on the right for on. The sound is one, and the hints and the tile counts of a new game are two more.
- The browser's own look of such inputs is never seen.

## Layout of the game
- Top bar: every player as a pill (avatar, name, tile count) in seat order, me included as "You". The pool count and a menu are at the right. From 600 px up the pills are centred.
- The pill of the player on turn is larger, on `--surface` with `--shadow-1`. An `--accent` ring around it shows the time left and turns `--bad` in the last 10 seconds. With no turn timer the ring is whole and still. The other pills are quiet: no background, and text in `--text-2`.
- On a phone, below 600 px, the top bar is one row of 44 px with 4 px above and below: the pills at the left, the pool and the menu at the right. Its height stays the same when the turn passes, a count changes, or a player goes away or comes back. Only with larger text may the pills wrap, and the pool and the menu stay in the first row.
- The pills on a phone show the avatar and the tile count. The one on turn also shows the name, at most 56 px wide and cut with "…". Below 400 px it shows no name either. A tap on a pill opens the name under it.
- A player who is away has an avatar at half opacity and the word "away" in the pill. On a phone the word is not in the pill, but beside the name that a tap opens. A screen reader says it in both.
- On a phone the focus ring of the pill on turn lies inside the pill, because the ring of the time is around it and the edge of the screen is close.
- In a game with hidden tile counts, only my own pill has a count. The pill of another player has no number, no word "tiles" and no gap for them: the name is in the middle of its height. On a phone it is only the avatar, in the middle of a pill 44 px wide. The pills stay at the left there, and the row keeps its height. Nothing else hints at the count, also not for a screen reader. When the game is finished, all counts are there again.
- When my turn starts, a "Your turn" banner in `--accent`, 22 px, slides down from the top centre, stays 1.2 s and leaves. It takes no focus and lets presses through. With reduced motion it only fades. It shows once per turn.
- The news of the last move is 15 px in `--text`, in a `--surface` pill with `--shadow-1` at the top centre of the table. It stays 4 s, takes no room and lets presses through.
- While another player moves tiles, the table shows each step, and the same pill says "Ada is moving tiles". That stays until their turn ends, and then the news of the finished move takes its place. I can't touch the table then, but my rack as always. The tile count in their pill changes only when the turn ends.
- A hint lifts its tiles and says what to do in the same pill, for 8 s: "Try blue 6, joker, 8, 9, 10 as a run: 40 points." or "Add red 7 to the red run." It goes before the news. A second press on Hint plays it, as one step for Undo. When nothing is found, the pill says "Nothing to play. Draw a tile."
- The menu has the actions of the turn first, with "Reset" as the last of them. A 1 px line in `--line` sets them apart from the rest: the sound, the settings, how to play and leaving. Escape and a press outside close the menu. "Close menu" shows only on a device with a touch screen.
- Middle: the table. It fills the whole width between the top bar and the shelf. A soft light, `--table-light`, is in the middle and falls off to `--table` at the edges. A 1 px inner line in `--table-edge` is at the top and the bottom. The light and the lines stay still while the melds scroll.
- The melds are in a centred column of at most 1200 px. They wrap in rows with 16 px between melds in a row. Between two rows are 4 px and the room for the text of a problem. Each row is centred, with the place for a new meld as part of it. The first row is a third of the way down. More rows grow from there, move up when they need the room, and then scroll. An empty table says "Drag tiles here to start a meld".
- The badge of a meld, with its value or whether it is valid, is 16 px high and sits on the right end of its underline, or of the lowest one. It begins right below the tiles, and never covers a tile, a grip or the next meld.
- What is wrong with a meld is said once, under it, in 13 px in `--bad`. Room for two lines is always kept there, also when it isn't my turn, so no meld moves when a text comes or goes. A meld that isn't valid while another player builds it has no text, no badge and no `--bad`: it isn't mine to fix.
- A meld takes a drop in a band around each row of its tiles: half a tile to the left, above and below, and one tile to the right. A meld with one or two tiles takes it at least to the end of its underline. The band also counts past the edge of the table, but never over the rack. Where bands meet, the meld with the nearer tiles wins. A drop left of the middle of the first tile goes before it, and one right of the last tile goes after it.
- While I drag a tile, at most one target is marked. The underline of the meld that would take it turns `--accent`, and the insertion mark shows where in the meld. Over the table in my turn there is always a target, except for a whole meld that is held over itself or over free space.
- A meld of 6 tiles or more has a line under each of its rows, and 24 px between the rows, in every turn. When I may move the meld, each of these lines drags it, and a click on one selects it. Under the pointer they all turn `--accent` together, 2 px thick.
- Such a meld has a seam at every place with at least 3 tiles on both sides. There the line has a break of 16 px, right under the gap between the two tiles, with a round grip of 8 px in `--text-2` in it. A press on the grip splits the meld, and the second part comes right after the first. The breaks stay when the line is `--accent`.
- The press target of a grip is 44 px wide and 24 px high, all of it below the tiles. The seams show only in my turn, on a meld that I may change, while no tile is held or selected.
- A drop on free table space, away from every meld, starts a new meld. The dashed "New meld" place shows only while a tile is held or selected. It fades in, one tile further from the meld before it than melds are from each other. In my turn its room is always kept, so the melds never move for it.
- Bottom: my rack, on a `--surface` shelf that rises from the table: a 1 px line in `--shelf-edge` at its top, and `--shadow-up` on the table. The shelf always has the height of two rows. On an upright phone it is only as high as the rows that there are, so the rack and the buttons sit together and the table gets the rest.
- My time left is the top line of the shelf: 4 px in `--accent`, as wide as the shelf. It shrinks to the left to nothing as the time runs out, and turns `--bad` in the last 10 seconds. When it isn't my turn, or with no turn timer, there is no such line.
- The tiles of the rack are in one row when they fit at their full size. Otherwise they share two rows evenly, or up to three on an upright screen, and the first rows take what is left over: 14 tiles are 7 and 7, and 15 are 8 and 7. A tile is never alone in a row. When the rows don't fit, the tiles get smaller, down to 30 px, and then the rack scrolls sideways.
- Right of the rack, or under it on an upright phone: the main button, which is **Draw** until I have moved a tile and **End turn** after, plus **Undo**, **Sort** and **Hint**. In a game without hints there is no **Hint**, here or in the menu, and the other two share its room. While I wait, "Waiting for Ada" is in the place of the main button.
- Under the buttons, one line of 13 px says why the turn can't end. When melds are wrong it only counts them, underlined in `--bad`: "1 meld to fix" or "3 melds to fix". A press on it scrolls to the first of them, lets it pulse and gives it the focus. Otherwise it says what is wrong with the turn, such as "Your first meld needs 30 points." A lost connection goes before both. The line always keeps its height.
- The points of the first meld, "First meld: 18 of 30", are in a line above the buttons that also keeps its height. On an upright phone they share the line under the buttons with the reason, and the two take a line each only when they don't fit beside each other.
- On an upright phone, and on a phone on its side, **Undo**, **Sort** and **Hint** show only their icons. Each still has its name for a screen reader, and is at least 44 px wide and high.
- The main button is `--accent`, with no line around it. Only one accent button is ever on a screen.
- A tip of the first game is a small `--surface` card with `--shadow-2`, next to what it is about and never over it. One at a time, with "Got it" and "Skip tips". It takes no focus, lets taps through, and hides while a tile is held or a dialog is open. The one about seams also hides while a tile is selected.

## Layout of the welcome card and the lobby
- The welcome card, from top to bottom: the name, "Time per turn", "Game options", **Play with bots**, **Create a game**, and joining with a code. On a phone on its side the name is in one row with the time and "Game options", at the top of it, and the two buttons share the next row.
- "Time per turn" is one segmented control: **30 s**, **1 min**, **2 min** and **No timer**. 1 min is chosen the first time, and after that the last choice. Below 480 px, and on a phone on its side, they are two by two.
- "Game options" is a quiet row, 44 px high, with no background, the words in `--text-2` and an arrow that points down at the right. A press opens the switches under it, and the arrow turns up in `--t-base`. With reduced motion it is turned at once. The row is closed on every visit, so that the two buttons fit on a small phone.
- "Hints" is one switch in it, with its name at the left. It is on the first time, and after that as the last choice. Its icon is a light bulb, with a line through it when the hints are off.
- "Show tile counts" is the switch under it, and works the same. Its icon is a tile with a 1 on it, with a line through it when the counts are hidden.
- Joining with a code is the third thing on the card, so it takes little room: from 480 px the six boxes and **Join** are one row, all 44 px high. Below that the button is under the boxes.
- A few faint tiles drift behind the welcome page, in a lane on each side of the column with the logo, the line under it and the card. They stay at least 24 px away from the column. Where a lane is too narrow for a tile, below 768 px, there are none, and also none on a screen of at most 500 px high.
- While a request runs, the time and the two switches are disabled like the buttons. "Game options" still opens and closes.
- The lobby says the time in one quiet line in `--text-2` above the seats: "1 minute per turn" or "No turn timer". In a game without hints the line says that too: "1 minute per turn · No hints". Hidden tile counts come last: "1 minute per turn · No hints · Hidden tile counts". Everyone sees it, and nobody can change it there.
- The button at the top of the lobby is **Copy invite link**, and says "Copied" for 2 s. On a device that is used by touch and can share, it is **Share invite** instead, with an arrow that points up out of a box. It opens the share sheet of the system. Beside it is a small **Copy link** with no box, which says "Copied" for 2 s.
- Closing the share sheet shows nothing. When sharing fails, the link is copied and a toast says "Link copied".
- Where the link can't be copied either, a press shows it in a field under the buttons, focused and selected, with "Copy this link" above it in 13 px in `--text-2`. The field goes when the link is shared or copied after all.
- A free seat shows the host **Add bot** and **Invite**, one above the other. "Invite" does the same as the button at the top: it copies the link and says "Copied" for 2 s, or it is **Share invite** with the icon and shares. The others see "Waiting…" there.
- **Start game** is a quiet, disabled button until the game can start, with the reason beside it in `--text-2`: "Add a bot or invite a player", "Waiting for everyone to be ready", or "Reconnecting…" while the connection is down. Then the reason goes, and it is the one accent button. Below 600 px the reason is under the buttons, in a line that keeps its height.

## Motion
- Durations: `--t-fast: 120ms` (hover, press), `--t-base: 220ms` (a tile settling, panels), `--t-slow: 420ms` (deal, screen changes).
- Easing: `--ease: cubic-bezier(.2, .8, .2, 1)` for almost everything. A dropped tile settles with `--ease-spring: cubic-bezier(.34, 1.56, .64, 1)`.
- Animate only `transform` and `opacity`.
- Tiles move with FLIP: measure before, apply the change, animate from the old place.
- The deal: tiles fly from the pool to the rack one by one, 40 ms apart.
- Another player's move: their tiles fly from their pill to the table, 60 ms apart. That happens at each step while they make the move. A tile that they move on the table glides, and one that they take back flies to their pill.
- When their turn ends with a play, the tiles that are there already settle: they sink, and the outline becomes the glow of the last move. They don't fly again. When the player draws instead, they fly back to the pill.
- Pointing at the grip of a seam, or focusing it, previews the split: the grip turns `--accent`, a hairline in `--accent` shows between the two tiles, and the two sides move 6 px apart, 3 px each, in `--t-fast`. Leaving puts them back. With reduced motion the tiles stay still. A press lets the two parts glide apart.
- An invalid meld shakes 6 px, three times, in 300 ms.
- The meld that "1 meld to fix" leads to pulses once: it grows to 1.04 and back in `--t-slow`, after the scroll. With reduced motion the table jumps there, and the meld fades to half and back in 240 ms.
- A win: confetti from the top for 2.5 s, made with a canvas, in the four tile colours.
- An illustration in "How to play" repeats every `--t-loop: 4000ms`.
- With `prefers-reduced-motion: reduce`, or the setting off: no travel, no shake, no confetti, no loops. Use a 120 ms fade. The setting puts `data-motion="reduced"` on `<html>`, so styles need a rule for both.

## Sound
- Made with the Web Audio API. No audio files.
- Short and soft: pick up (a click at 420 Hz, 30 ms), drop (220 Hz, 60 ms), draw, my turn (two rising notes), invalid (a low double thud), win (a four-note arpeggio).
- A split is one drop, however many tiles glide.
- A tile of another player is heard once, when it lands on the table. Moving it, taking it back and settling are silent.
- Off until the first tap or key press. A setting turns it off for good; it is remembered.

## Words
- Short, plain, sentence case. "Your turn", "Draw", "End turn", "Waiting for Ada".
- Errors say what to do: "This meld needs 3 tiles."
- No exclamation marks, except "You win!"

## Accessibility
- Everything works with the keyboard. Focus is always visible: a 2 px `--accent` ring with 2 px offset.
- Touch targets are at least 44 px. The grip of a seam is the exception: it is 44 px wide but only 24 px high, so that it never covers a tile. It is no stop for Tab. Shift + Enter on a tile, or a long press between two tiles, does the same. The line that counts the melds to fix is another exception: it is 24 px high, because "End turn" right above it also shows the wrong melds.
- Text contrast is at least 4.5:1 in both themes. Icons, tile marks, the orange tile numbers, the focus ring and the edge of a tile on the table need 3:1. Disabled controls and decorative lines are exempt.
- Any two of the four tile colours stay distinct with protanopia, deuteranopia and tritanopia. `src/styles/palette.spec.ts` checks it.
- Every tile has a spoken name: "red 7", "joker".
- Changes are announced politely through one live region: whose turn it is, what was played, the result. That another player is moving tiles is said once in each turn, not for every step, and a meld that they are still building is never called "not valid". An open dialog silences the page around it, so the region moves into the top open dialog, and back when it closes.
- Keys: Tab moves between the top bar, the table, the rack and the actions. In the table and the rack, the arrow keys, Home and End move between tiles. Space picks a tile up, and with Shift adds it to the selection. With a tile picked up, the arrow keys, Home and End move the place where it will land, Space or Enter drops it, and Escape cancels.
- A segmented control is one stop for Tab. The arrow keys pick the next or the previous answer, and Home and End the first and the last. A screen reader hears a group with a name, and one checked answer in it.
- Dialogs and sheets are a native `<dialog>`: they keep the focus, close with Escape, and give the focus back. After the result is closed, "Show result" opens it again.
- With forced colours (`forced-colors: active`) tiles have a real border, marks use `CanvasText`, and what a shadow or a tint says otherwise is an outline in `Highlight`. An invalid meld has a dashed line.
- Text can be zoomed to 200%: what holds text grows with it, and the page scrolls when the screen is too short.
