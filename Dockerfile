# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /src
ENV NG_CLI_ANALYTICS=false
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY angular.json tsconfig*.json ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.31-alpine
# The filter keeps nginx's own variables, such as $uri, out of the template's substitution.
ENV API_UPSTREAM=server:3000 NGINX_ENVSUBST_FILTER='^API_UPSTREAM$'
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/dist/ng-rummi-q-client/browser /app
USER 101
EXPOSE 8080
# The IP, because localhost may resolve to IPv6, where nginx doesn't listen.
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
	CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
