FROM node:24.24.0-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 AS node-runtime
# CPython 3.14.10 has a FIPS regression; use the unaffected stable official runtime.
FROM python:3.15.2-alpine3.24@sha256:0f9552bb28711333da16915ec146f5e6bb44a7fdac9ced15dc17c2e0206346dd AS python-runtime
FROM node-runtime AS base
WORKDIR /app
COPY package*.json ./
COPY scripts/dependency-patches/typedoc-minimatch.mjs ./scripts/dependency-patches/typedoc-minimatch.mjs
COPY apps/frontend/package*.json ./apps/frontend/
COPY packages/shared/package*.json ./packages/shared/
RUN npm ci --no-audit --no-fund --workspace=apps/frontend --workspace=packages/shared

# ── Dev ────────────────────────────────────────────────────────
FROM base AS dev
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "-w", "apps/frontend"]

# ── Build ──────────────────────────────────────────────────────
FROM base AS builder
ARG APP_VERSION=dev
ENV VITE_APP_VERSION=${APP_VERSION}
COPY . .
RUN npm run build -w packages/shared
RUN npm run build -w apps/frontend

# ── Prod — serve estático via Nginx ───────────────────────────
FROM nginx:1.30.7-alpine@sha256:bef154735288bc38d99fac41ae63730684bcc661503673a04a0f9bc526ba8598 AS prod
ARG APP_VERSION=dev
LABEL org.opencontainers.image.version="${APP_VERSION}"
# Static serving and the Python/Node TLS worker do not use curl or libcurl.
RUN sed -i 's/dl-cdn.alpinelinux.org/dl-4.alpinelinux.org/g' /etc/apk/repositories \
  && apk --no-network del nginx-module-image-filter curl libcurl \
  && apk --timeout 30 upgrade --no-cache \
  && apk --timeout 30 add --no-cache "busybox>=1.37.0-r35" "zlib>=1.4-r0" "libxslt>=1.1.43-r4"
COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html
COPY docker/nginx.https.conf /etc/nginx/nginx.conf
EXPOSE 80

# ── Kubernetes — HTTP neutro atrás de Ingress ─────────────────
# Mantém o target `prod` intacto para instalações Docker existentes.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS prod-k8s
ARG APP_VERSION=dev
LABEL org.opencontainers.image.version="${APP_VERSION}"
USER root
# Static serving and the Python/Node TLS worker do not use curl or libcurl.
# nginx-unprivileged 1.30.7 ainda não publicado: nginx corrigido do repositório oficial nginx.org (chave já presente na base).
RUN sed -i 's/dl-cdn.alpinelinux.org/dl-4.alpinelinux.org/g' /etc/apk/repositories \
  && apk --no-network del nginx-module-image-filter curl libcurl \
  && apk --timeout 30 upgrade --no-cache \
  && apk --timeout 30 add --no-cache --repository https://nginx.org/packages/alpine/v3.24/main \
    "nginx~1.30.7" "nginx-module-geoip~1.30.7" "nginx-module-njs~1.30.7" "nginx-module-xslt~1.30.7" \
  && apk info -e "nginx>=1.30.7-r1" \
  && apk --timeout 30 add --no-cache "busybox>=1.37.0-r35" "zlib>=1.4-r0" "libxslt>=1.1.43-r4"
USER 101
ENV API_UPSTREAM=api:3000
ENV GATEWAY_UPSTREAM=ssh-gateway:3001
COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html
COPY docker/nginx.k8s.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 8080

# Optional certificate worker. Same Nginx base as prod; no frontend assets needed.
FROM nginx:1.30.7-alpine@sha256:bef154735288bc38d99fac41ae63730684bcc661503673a04a0f9bc526ba8598 AS tls-agent
ARG APP_VERSION=dev
LABEL org.opencontainers.image.version="${APP_VERSION}"
COPY --from=python-runtime /usr/local /usr/local
COPY docker/tls-requirements.txt /tmp/tls-requirements.txt
# Static serving and the Python/Node TLS worker do not use curl or libcurl.
RUN sed -i 's/dl-cdn.alpinelinux.org/dl-4.alpinelinux.org/g' /etc/apk/repositories \
  && apk --no-network del nginx-module-image-filter curl libcurl \
  && apk --timeout 30 upgrade --no-cache \
  && apk --timeout 30 add --no-cache "busybox>=1.37.0-r35" "zlib>=1.4-r0" "libxslt>=1.1.43-r4" \
  && apk --timeout 30 add --no-cache libstdc++ openssl ca-certificates libbz2 libexpat libffi gdbm xz-libs ncurses-libs readline sqlite-libs libuuid \
  && python3 -m venv --without-pip /opt/certbot \
  && python3 -m pip --python /opt/certbot/bin/python install --no-cache-dir --only-binary=:all: -r /tmp/tls-requirements.txt \
  && python3 -m pip uninstall --yes pip \
  && rm /tmp/tls-requirements.txt
# Pin only the signed SQLite library from Alpine edge, without the CLI.
ADD --checksum=sha256:fe362008f747976163fef057d47ae5560836abb8c4baa742f7447b3053f496d3 https://dl-cdn.alpinelinux.org/alpine/edge/main/x86_64/sqlite-libs-3.55.0-r0.apk /tmp/sqlite-libs-3.55.0-r0.apk
RUN apk add --no-cache /tmp/sqlite-libs-3.55.0-r0.apk && rm /tmp/sqlite-libs-3.55.0-r0.apk && test ! -e /usr/bin/sqlite3
ENV PATH="/opt/certbot/bin:${PATH}"
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY docker/nginx.https.conf /etc/nginx/nginx.conf
COPY tools/tls /opt/nodeaccess-tls
COPY tools/shared/trusted-executable.cjs /opt/shared/trusted-executable.cjs
STOPSIGNAL SIGTERM
ENTRYPOINT ["sh", "/opt/nodeaccess-tls/entrypoint.sh"]
