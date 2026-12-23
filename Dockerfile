# syntax=docker/dockerfile:1

FROM node:22.21.1-alpine3.22 AS build
WORKDIR /src
ENV NG_CLI_ANALYTICS=false
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY angular.json tsconfig*.json ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.28.0-alpine3.21
# TRUSTED_PROXIES: the ranges of the proxies in front, such as Cloudflare. Empty: none is believed.
# TLS_DIR: a folder with cert.pem and key.pem. Empty: only http.
ENV API_UPSTREAM=server:3000 TRUSTED_PROXIES="" TLS_DIR=""
# The filter keeps nginx's own variables, such as $uri, out of the template's substitution.
ENV NGINX_ENVSUBST_FILTER='^(API_UPSTREAM|REAL_IP_RANGES|TLS_LISTEN|TRUSTED_RANGES)$'
# Before 20-envsubst-on-templates.sh. The entrypoint skips it unless it is executable.
COPY --chmod=755 docker/16-trusted-proxies.envsh /docker-entrypoint.d/
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/dist/ng-rummi-q-client/browser /app
USER 101
EXPOSE 8080 8443
# The IP, because localhost may resolve to IPv6, where nginx doesn't listen.
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
	CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
