#!/bin/sh
# Checks a built image of the client with real requests: sh docker/check-image.sh IMAGE
# A second nginx plays the server and answers with what it got. Needs Docker. CI runs it.
set -eu

image=${1:?Usage: sh docker/check-image.sh IMAGE}
name=rummi-q-check-$$
work=$(mktemp -d)
failed=0

cleanup() {
	docker rm -f "$name-server" "$name-client" "$name-plain" "$name-other" >/dev/null 2>&1 || true
	docker network rm "$name" >/dev/null 2>&1 || true
	rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

fail() {
	echo "FAIL $1"
	failed=1
}

# is NAME FOUND WANTED
is() {
	if [ "$2" = "$3" ]; then echo "ok   $1"; else fail "$1: '$2' and not '$3'"; fi
}

# The status of one start of nginx that only tests the config. More arguments go to `docker run`.
tested() {
	if docker run --rm -e API_UPSTREAM=127.0.0.1:3000 "$@" "$image" nginx -t >"$work/log" 2>&1; then
		echo good
	elif grep -q '^16-trusted-proxies: ' "$work/log"; then
		echo refused
	else
		echo broken
	fi
}

# ask CONTAINER PATH [CURL OPTIONS]: the headers go to $work/head and the body to $work/body.
ask() {
	container=$1
	path=$2
	shift 2
	docker exec "$name-other" curl -sS --max-time 10 --path-as-is -D - -o /tmp/body "$@" \
		"http://$container:8080$path" | tr -d '\r' >"$work/head"
	docker exec "$name-other" cat /tmp/body >"$work/body"
}

status() { awk 'NR == 1 { print $2 }' "$work/head"; }

header() { grep -i "^$1:" "$work/head" | sed 's/^[^:]*: *//'; }

echo "== The config"
is "an empty list" "$(tested)" good
is "a filled list" "$(tested -e 'TRUSTED_PROXIES=192.0.2.0/24, 2001:db8::/32 198.51.100.7')" good
is "a range of everyone stops the start" "$(tested -e TRUSTED_PROXIES=0.0.0.0/0)" refused
is "a host name stops the start" "$(tested -e TRUSTED_PROXIES=proxy.example)" refused
is "a missing certificate stops the start" "$(tested -e TLS_DIR=/etc/nginx/tls)" refused
if command -v openssl >/dev/null; then
	mkdir "$work/tls"
	openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=check.example \
		-keyout "$work/tls/key.pem" -out "$work/tls/cert.pem" 2>/dev/null
	# A key for this check only. The user in the image has another number than this one.
	chmod 755 "$work" "$work/tls"
	chmod 644 "$work/tls/key.pem" "$work/tls/cert.pem"
	is "with TLS" "$(tested -e TLS_DIR=/etc/nginx/tls -v "$work/tls:/etc/nginx/tls:ro")" good
else
	fail "openssl is missing, so TLS wasn't checked"
fi

echo "== The files"
files=$(docker run --rm --entrypoint find "$image" /app -type f)
is "no source maps and no specs" "$(echo "$files" | grep -cE '\.map$|\.spec\.' || true)" 0
is "no links to source maps" \
	"$(docker run --rm --entrypoint grep "$image" -rl sourceMappingURL /app | wc -l | tr -d ' ')" 0
hashed=$(echo "$files" | grep -E '/main-[A-Z0-9]{8}\.js$' | sed 's|^/app||')

# It sends headers of its own, which must not come twice.
cat >"$work/echo.conf" <<'EOF'
server {
	listen 3000;
	client_max_body_size 1m;
	location / {
		default_type text/plain;
		add_header Cache-Control "public, max-age=10" always;
		add_header X-Content-Type-Options "nosniff" always;
		add_header Strict-Transport-Security "max-age=1" always;
		return 200 "for=$http_x_forwarded_for proto=$http_x_forwarded_proto\n";
	}
	location = /api/missing { return 404; }
}
EOF
chmod 755 "$work"
chmod 644 "$work/echo.conf"

docker network create "$name" >/dev/null
docker run -d --name "$name-server" --network "$name" --entrypoint nginx \
	-v "$work/echo.conf:/etc/nginx/conf.d/default.conf:ro" "$image" -g 'daemon off;' >/dev/null
# Everything here comes from this one address, and one of the two clients trusts it.
docker run -d --name "$name-other" --network "$name" --entrypoint sleep "$image" 600 >/dev/null
address=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$name-other")
for one in client plain; do
	trusted=
	[ "$one" = plain ] || trusted=$address
	docker run -d --name "$name-$one" --network "$name" --read-only --cap-drop ALL \
		--security-opt no-new-privileges:true --tmpfs /tmp \
		--tmpfs /etc/nginx/conf.d:uid=101,gid=101,mode=0755 \
		-e "API_UPSTREAM=$name-server:3000" -e "TRUSTED_PROXIES=$trusted" "$image" >/dev/null
done
for one in client plain; do
	tries=0
	until docker exec "$name-$one" wget -q -O /dev/null http://127.0.0.1:8080/healthz 2>/dev/null; do
		tries=$((tries + 1))
		if [ "$tries" -ge 40 ]; then
			docker logs "$name-$one"
			echo "FAIL $one doesn't start"
			exit 1
		fi
		sleep 0.5
	done
done

echo "== The address and the scheme"
forge() {
	ask "$name-$1" /api/health -H 'CF-Connecting-IP: 203.0.113.9' \
		-H 'X-Forwarded-For: 198.51.100.1' -H 'X-Forwarded-Proto: https'
	cat "$work/body"
}
is "a trusted proxy is believed" "$(forge client)" "for=203.0.113.9 proto=https"
is "HSTS after https" "$(header Strict-Transport-Security)" "max-age=31536000"
is "nobody else is believed" "$(forge plain)" "for=$address proto=http"
is "no HSTS after http" "$(header Strict-Transport-Security)" ""

echo "== The headers"
head -c 20000 /dev/zero | tr '\0' a >"$work/big"
docker exec -i "$name-other" sh -c 'cat >/tmp/big' <"$work/big"
# page NAME PATH STATUS CACHE [CURL OPTIONS]
page() {
	what=$1 path=$2 code=$3 cache=$4
	shift 4
	ask "$name-client" "$path" -H 'X-Forwarded-Proto: https' "$@"
	is "$what: the status" "$(status)" "$code"
	is "$what: the cache" "$(header Cache-Control)" "$cache"
	for one in Content-Security-Policy X-Content-Type-Options Referrer-Policy X-Frame-Options \
		Permissions-Policy Strict-Transport-Security Cache-Control; do
		is "$what: $one once" "$(grep -ic "^$one:" "$work/head" || true)" 1
	done
	is "$what: no version of nginx" "$(header Server)" nginx
}
page "the page" / 200 no-cache
page "a file with a hash" "$hashed" 200 "public, max-age=31536000, immutable"
page "a missing file" /main-AAAAAAAA.js 200 no-cache
page "a missing manifest" /missing.webmanifest 404 no-store
page "the manifest" /manifest.webmanifest 200 no-cache
page "the server" /api/leaderboard 200 no-store
page "a 404 of the server" /api/missing 404 no-store
page "a dotted path" /api/../api/health 404 no-store
page "an encoded path" /api/x/%2e%2e/health 404 no-store
# nginx reads this one as /health, which is an address of the app.
page "a path that leaves /api/" /api/%2e%2e/health 200 no-cache
page "a big body" /api/players 413 no-store --data-binary @/tmp/big

echo "== The nonce"
nonces() {
	ask "$name-client" /
	in_header=$(header Content-Security-Policy | sed -n "s/.*'nonce-\([0-9a-f]*\)'.*/\1/p")
	in_page=$(sed -n 's/.*ngcspnonce="\([^"]*\)".*/\1/p' "$work/body")
}
nonces
first=$in_header
is "is 32 characters long" "${#first}" 32
is "is the same in the page" "$in_page" "$first"
is "leaves no placeholder" "$(grep -c __CSP_NONCE__ "$work/body" || true)" 0
nonces
if [ "$in_header" = "$first" ]; then fail "is the same twice"; else echo "ok   is new each time"; fi

[ "$failed" = 0 ] || exit 1
echo "All checks passed."
