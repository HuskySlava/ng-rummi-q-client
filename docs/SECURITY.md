# Security of the client

What the client protects, what it doesn't, and who decides.

## The server is the authority
The server decides every move, seat and score. The client checks moves only to give fast feedback, and anyone can change a client. So nothing here replaces a check on the server, and the server must never trust a message because "the client wouldn't send that".

## What the client protects
- **Names are text.** Other people choose the names. They are always set as text, never as HTML, and shown inside `<bdi>`, so they can't add elements, run code or reorder the text around them. Long names are cut by CSS, never in the code. Only the avatar takes the first character, and it takes a whole one, also of an emoji with joiners. Use `rq-player-name` for a name, and `rq-message` for a sentence with a name in it.
- **No dangerous sinks.** The code never turns a text into HTML or code. A spec scans `src/` and `public/` for that.
- **Messages are checked.** `message-guards.ts` refuses a message that can't belong to a real game, such as one with an unknown tile, the same tile twice or a fifth seat. The screen stays as it was. The console gets one line with the count of refused messages, and never what was in them. Unknown extra fields are ignored.
- **The token.** It leaves the app in two places only: the `Authorization` header and the `hello` message. It is never in an address or in the console. An error from the server that repeats it is replaced with our own text.
- **Links.** A lobby code from an address must be a valid code, or it is ignored. The invite link is made of the page's own origin and a valid code. The app never goes to an address that comes from a parameter. The share sheet of the system receives only the title "Rummi Q", the sentence "Join my game of Rummi Q" and the invite link, and never the name or the token of the player.
- **The content policy.** A `<meta>` in `src/index.html` allows only scripts from our own origin, and no inline ones. That is why the theme script is the file `public/theme-init.js`. Inline styles are allowed, because Angular adds the styles of components that way. The page sends no referrer.

## What it doesn't protect
- **The token in `localStorage`.** It is saved there, so a player stays the same after a reload. Any code that runs on our origin can read it.
- **A shared or infected device, and browser extensions.** They can read and change everything that the page can.
- **A hostile server.** The client checks the form of the messages, not whether the game is fair.
- **Names that look like another name, or like nothing.** The client shows a name as it was typed. Refusing one is up to the server.

## "Forget me on this device"
It is in the settings. It leaves the lobby, removes everything that the app stored in this browser, and starts the app again. Two limits:
- It deletes nothing on the server. The profile and its scores stay there, but without the token nobody can use them.
- Another open tab still has the old profile in memory, and may store settings or the state of a game again. Close the other tabs first.

Every key in the storage must start with `rq-` or `rummi-q.`, or it wouldn't be removed.

## What the web server must do
A `<meta>` can't do everything, so the server that sends the page should add response headers:
- **Framing.** `frame-ancestors` doesn't work in a `<meta>`. Send `Content-Security-Policy: frame-ancestors 'none'`, or another site can put the app in a frame.
- **A stricter `connect-src`.** The `<meta>` allows a WebSocket to any host with `ws:` and `wss:`. A header can name the one host.
- **HTTPS.** Without it, others on the network can read the token. The browser also has no share sheet and no clipboard then, except on localhost, so the app shows the invite link to copy by hand.
