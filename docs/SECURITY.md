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
- **The content policy.** See below. The page sends no referrer, because the address of a lobby has its code.

## The content policy
There are two, and a browser obeys both, so the stricter one decides:

| Where | For | Styles | Framing |
|---|---|---|---|
| The header of nginx | The deployed app | Our own files, and `<style>` elements with the nonce of this answer | Nobody may frame the page |
| The `<meta>` in `src/index.html` | Also `npm start`, which has no nginx | Inline ones are allowed, because nobody fills in a nonce there | Can't be said in a `<meta>` |

Everything else is the same in both, and a spec compares them: scripts and connections only from our own host, images from there or from `data:`, no inline script, no plugins and no form that sends to an address.

- **The nonce.** Angular adds the styles of a component as `<style>` elements, and gives them the value of `ngCspNonce` on `<app-root>`. The file has the placeholder `__CSP_NONCE__`. For every answer nginx puts a new value there and in the header. If that doesn't happen, the components have no styles.
- **No `style="…"` in a template.** The header blocks it. Bind it instead, as in `[style.width.px]`: Angular sets that by code, which is allowed.
- **The order in `src/index.html`.** The policy must come before anything that loads or runs. `theme-init.js` comes next and isn't deferred, because the saved theme must be there before the first paint. It is a file of its own because inline scripts are blocked. It uses the same keys in the storage as `ThemeService` and `SettingsService`.
- **No comments** in `src/index.html` and `public`: they would be shipped as they are. Explain things here instead.

## What it doesn't protect
- **The token in `localStorage`.** It is saved there, so a player stays the same after a reload. Any script that runs on our page can read it, play as this player, also later and from elsewhere, and change what the page shows. The content policy is what stands against such a script.
- **A shared or infected device, and browser extensions.** They can read and change everything that the page can.
- **A hostile server.** The client checks the form of the messages, not whether the game is fair.
- **Names that look like another name, or like nothing.** The client shows a name as it was typed. Refusing one is up to the server.

## "Forget me on this device"
It is in the settings. It leaves the lobby, removes everything that the app stored in this browser, and starts the app again. Two limits:
- It deletes nothing on the server. The profile and its scores stay there, but without the token nobody can use them.
- Another open tab still has the old profile in memory, and may store settings or the state of a game again. Close the other tabs first.

Every key in the storage must start with `rq-` or `rummi-q.`, or it wouldn't be removed.

## What nginx does
The config is `docker/nginx.conf.template`, and `nginx.spec.ts` checks it. Who sends the app in another way must do the same.
- **The address of the player.** The server limits requests by address, so it must be the real one. nginx takes it from `CF-Connecting-IP`, but only when the connection comes from a range in `TRUSTED_PROXIES`. The list is empty by default, and then nobody is believed. The server always gets exactly one address, never the list that a browser sent. A value that is no range, or a range of everyone, stops the start.
- **The scheme.** It is `https` when a trusted proxy says so, and otherwise what nginx saw.
- **Headers.** Every answer has them, also errors and those of the server: the policy above, `nosniff`, no referrer, no framing, and no camera, microphone or place. After https it also has HSTS for a year, for this host only.
- **Caching.** Files with a hash in their name are kept for a year. The page, the manifest and all other files are checked again each time. Answers under `/api/` and errors are never kept.
- **Limits.** 16 kB for a body, 100 connections for one address, and short timeouts. The server has its own, stricter limits. This is only the second line.
- **Paths.** Only `/api/` reaches the server, and only with letters, digits, `_`, `-` and `/` in the path. A new address in the protocol with another character needs a change here.

**HTTPS** comes from Cloudflare or from the certificate in nginx: see [DEPLOY.md](DEPLOY.md). Without it, others on the network can read the token. The browser also has no share sheet and no clipboard then, except on localhost, so the app shows the invite link to copy by hand.

What was checked before the first deployment is in [AUDIT.md](AUDIT.md).
