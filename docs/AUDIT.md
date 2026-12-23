# Security audit

2026-12-23. The client and its nginx, before they go on the internet behind Cloudflare. It was done by reading the code, and by specs. The server had an audit of its own.

**What wasn't run:** Docker wasn't available. So nginx itself never read the config here, no compose file was started or checked with `docker compose config`, and the version tags of the images weren't looked up. `docker/check-image.sh` tests the real image, and CI runs it. It must pass before anything goes live.

## What was checked

| Point | Result | What backs it |
|---|---|---|
| 1. The real address | Fixed | `nginx.spec.ts`, `check-image.sh` |
| 2. Headers | Fixed | `nginx.spec.ts`, `index-html.spec.ts`, `check-image.sh` |
| 3. Caching | Fixed | `nginx.spec.ts`, `check-image.sh` |
| 4. The proxy to the server | Fixed | `nginx.spec.ts`, `check-image.sh` |
| 5. Text on the page | Held, more specs | `no-sinks.spec.ts`, `hostile-names.spec.ts` |
| 6. The address bar | Held, more specs | `lobby.guard.spec.ts`, `welcome-page.spec.ts`, `app.routes.spec.ts`, `no-sinks.spec.ts` |
| 7. The token | Held, more specs | `token.spec.ts`, `forget-device.spec.ts`, `protocol-guards.spec.ts` |
| 8. What is shipped | Fixed | `index-html.spec.ts`, `deploy.spec.ts`, `check-image.sh` |
| 9. Running it for real | Added | `deploy.spec.ts`, which reads only the text of the files |
| 10. Known holes | Added | The job `audit` in the workflow |
| 11. Deploy notes | Added | [DEPLOY.md](DEPLOY.md) |

## What was fixed

- Behind a proxy, all players had the same address for the server. nginx now takes the real one, but only from trusted proxies.
- The scheme was always `http` behind a proxy. It is now `https` when a trusted proxy says so, and then HSTS is sent.
- Inline styles were allowed. The header now allows only styles with a nonce. The `<meta>` still allows them, for `npm start`; the header decides.
- Connections to any WebSocket were allowed. Now only to our own host.
- `frame-ancestors 'none'` was missing. Only the older `X-Frame-Options` was there.
- Answers of the server had no fixed cache rule, and an error could be kept for a year. Neither is kept now.
- There was no limit in nginx for the size of a body, for slow requests or for connections.
- Encoded and dotted paths could reach the server. Only plain ones do now.
- A redirect could name the inner port and scheme.
- The client could reach Redis over the network. Now only the server can.
- Comments of the page and of the theme script were shipped.
- The images were pinned only loosely.

## What a script on the page could do

If an attacker got a script into the page, it could read the token, play as this player, also later and from elsewhere, and change what the page shows. The content policy stands against it: only script files from our own host run, and the page can connect only to that host. No spec can prove that no way in exists.

## What is left open

- The token is kept in `localStorage`. A cookie that scripts can't read would need another protocol.
- A flood from many addresses isn't stopped by limits for each address. Cloudflare must do that.
- A large network behind one address, such as a school, can reach the limit of connections.
- `npm audit` couldn't run here. Its first result must be read, and a finding fixed in a task of its own.
- The compose files, the settings of Cloudflare and the jobs on GitHub are untested.

## What the person who deploys must do

1. See that the jobs `docker` and `audit` are green, and read the result of `audit`.
2. Follow [DEPLOY.md](DEPLOY.md) from the start, with "Full (strict)" and a closed firewall.
3. Do all checks from outside at its end. Only the last one proves that the real address arrives.
4. With an open port, renew the ranges of Cloudflare every few months.
