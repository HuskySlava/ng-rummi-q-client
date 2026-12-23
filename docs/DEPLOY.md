# Deploying

How to run the game on one VPS behind Cloudflare. Do the steps in this order. [SECURITY.md](SECURITY.md) says why nginx does what it does.

```
player → Cloudflare → nginx with the client → server → Redis
```

There are two ways from Cloudflare to the VPS:

| | Way A: a tunnel | Way B: an open port |
|---|---|---|
| Open ports for the web | None | 443, only for Cloudflare |
| TLS to the VPS | Part of the tunnel | A certificate in our nginx |
| `TRUSTED_PROXIES` | `172.30.58.1` | The ranges of Cloudflare, which change |

**Take way A** unless something speaks against it. Less can go wrong.

## 1. What you need

- A domain that is on Cloudflare.
- A VPS with Docker, and Docker Compose 2.24.4 or newer. An older one can't read `!override`.
- Both repos side by side: this one as `client`, and `go-rummi-q-server` as `server`.

In `client`, make a file `.env`. Git ignores it.

```sh
RQ_DOMAIN=play.example.com
TRUSTED_PROXIES=172.30.58.1
```

## 2. Way A: the tunnel

1. Install `cloudflared` on the VPS itself, not in a container, and make a tunnel in the dashboard of Cloudflare.
2. Give the tunnel the public host name `RQ_DOMAIN`, with the service `http://127.0.0.1:8080`.
3. Leave `TRUSTED_PROXIES=172.30.58.1`. The tunnel comes to nginx from the gateway of the network in `compose.prod.yaml`.
4. In the firewall of the provider, close every port except the one for SSH.
5. Start it:

```sh
docker compose -f compose.yaml -f compose.prod.yaml up -d --build
```

The tunnel is encrypted, so there is no certificate to install. The setting "Full (strict)" only matters for way B, but set it here too: it is right for everything else on the domain.

## 3. Way B: port 443

1. **The certificate.** In Cloudflare, under SSL/TLS, make an Origin certificate for `RQ_DOMAIN`. Put it into a folder on the VPS as `cert.pem` and `key.pem`. nginx runs as user 101 and must be able to read both, and nobody else: `chown 101` and `chmod 400`.
2. **The mode.** Set SSL/TLS to **Full (strict)**. Then Cloudflare checks the certificate. With "Flexible" the way to the VPS isn't encrypted, and with "Full" nobody checks who answers.
3. **The ranges.** Set `TRUSTED_PROXIES` to all IPv4 ranges on <https://www.cloudflare.com/ips/>, split by commas. Add the folder: `TLS_CERT_DIR=/path/to/the/folder`.
4. **The firewall.** Let only those ranges reach port 443, in the firewall **of the provider**. Ports that Docker publishes go around `ufw`, so a rule there does nothing. Everything else stays closed, except SSH.
5. **DNS.** One proxied `A` record. No `AAAA` record: the port is open for IPv4 only, because Docker can hide the real address of who comes over IPv6. Players can still use IPv6 to Cloudflare.
6. Start it:

```sh
docker compose -f compose.yaml -f compose.prod.yaml -f compose.tls.yaml up -d --build
```

The firewall and `TRUSTED_PROXIES` belong together. Other customers of Cloudflare send from the same ranges, so also turn on Authenticated Origin Pulls if you can, or take way A.

## 4. The settings of Cloudflare

- **WebSockets: on**, under Network. The game doesn't work without them. Cloudflare closes a connection that is silent for about 100 seconds. The client sends a ping every 20 seconds, so that is fine. It also closes some when it updates its own servers, and then the client connects again.
- **Always Use HTTPS: on.** nginx sends HSTS for a year, so the domain must stay on https.
- **Cache rule:** "Bypass cache" for addresses that start with `/api/`. nginx already forbids it, and this is the second lock.
- **Browser Cache TTL: "Respect Existing Headers".** Any other value replaces what nginx says, and players would keep an old page.
- **No "Cache Everything"** rule. The page has a nonce that must be new for each answer.
- **Off:** Rocket Loader, Email Address Obfuscation, and Web Analytics that is added to the page by itself. They put scripts into the page, which the content policy blocks.
- **No challenges for the game:** Bot Fight Mode and "Under Attack" answer calls to `/api/` with a page, and the game breaks. Turn the second one on only during an attack.
- **No rule that rewrites** anything under `/api/`: no transform, redirect or header rule.

## 5. Start, update and renew

- **Look at it:** `docker compose ps` must show all three as healthy. If the client restarts all the time, read `docker compose logs client`: a wrong `TRUSTED_PROXIES` or a missing certificate stops it, with one line that says why.
- **Update:** pull both repos and run the same `up -d --build` again. Running games are kept in Redis.
- **Renew the ranges** (way B): look at the list of Cloudflare every few months. Change `TRUSTED_PROXIES` and the firewall together, and run `up -d` again. If one is missing, its players share one limit or can't connect.
- **Known holes:** read the job `audit` of the workflow every week.

## 6. Check it from outside

Do this after the first start, and after each change of the proxies. Use a computer that isn't the VPS.

1. **The headers.** `curl -sI https://play.example.com/` shows `content-security-policy` with a nonce, `strict-transport-security` and `cache-control: no-cache`. Without the HSTS header, nginx doesn't trust the proxy.
2. **The nonce.** The page has colours and rounded tiles, and the console of the browser shows no blocked style. Also move a tile in a game.
3. **The cache.** Call `https://play.example.com/api/leaderboard` twice. Both answers have `cache-control: no-store`, and `cf-cache-status` is never `HIT`.
4. **The WebSocket.** Play a game with bots, and leave it open for three minutes. No "Reconnecting" shows.
5. **The VPS itself.** `curl -skm 5 https://ADDRESS-OF-THE-VPS/` and `curl -sm 5 http://ADDRESS-OF-THE-VPS:8080/` both get no answer.
6. **The real address.** This is the proof that players don't share their limits:
   1. On one network, ask for a code again and again: `for i in $(seq 100); do curl -s -o /dev/null -w '%{http_code}\n' https://play.example.com/api/lobbies/AAAAAA; done`. After about 60 in a minute it prints 429.
   2. At the same time, from a second network, such as a phone without Wi-Fi, open the same address. It must still answer 404 or 200.
   3. If the second one gets 429 too, both have the same address for the server. `TRUSTED_PROXIES` is wrong.
   4. Repeat the first step with `-H 'X-Forwarded-For: 203.0.113.9'`. It must still be 429: nobody can choose their address.
