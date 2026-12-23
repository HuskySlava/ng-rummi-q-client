# Changelog

## 1.0.0

The first version.

### Playing

- Play with bots with one press, or create a game for 2 to 4 players.
- Invite people with a link or a 6-character code.
- A lobby with four seats, where the host adds bots and starts the game.
- Move tiles by dragging them or by pressing them, one or several at a time.
- Split melds, and join whole melds.
- Tiles go to the right place in a meld by themselves when there is only one.
- The points of the first meld, a mark on each changed meld, and a text that says what is wrong.
- Hints, undo, reset, and sorting by colour, by number and into sets.
- A ring for the time of the turn.
- A new connection after a drop, which keeps the unfinished turn if it is still the same turn.
- The scores at the end, a rematch, and a leaderboard.
- "How to play" with five cards, and tips in the first game.

### Look and motion

- Light and dark themes, which follow the system or a setting.
- A layout for phones, tablets and computers.
- Tiles that travel from where they were to where they go.
- Confetti for the winner.

### Sound

- Short sounds for tiles, turns, mistakes, the last seconds and the end, made in the browser without audio files.
- Vibration on devices that have it.
- One switch for both.

### Accessibility

- A whole game can be played with the keyboard, with shortcuts for the actions of a turn.
- Spoken names for tiles and melds, and spoken news of the game.
- A mark for each tile colour, so nothing depends on colour alone.
- Reduced motion, larger tiles, and support for forced colours.

### Security and privacy

- Names of players are always shown as text.
- Messages of the server are checked before they are used.
- "Forget me on this device" removes everything that the app stored in the browser.
- A strict content policy: only our own scripts and styles run, and the page connects only to its own host.

### Running it

- One command starts Redis, the server and the client with Docker.
- Settings and notes to run it on a VPS behind Cloudflare, where each player keeps their own limits.
- The app can be installed on phones and computers.
