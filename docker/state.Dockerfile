# Fetch with bounded retries while retaining TLS verification and the reviewed checksum.
FROM container-registry.oracle.com/mysql/community-server:8.4.12@sha256:7dcc4add9183664de3a214daf85a50c3ba6cccfd7534f700b6561bf5b41885be AS mysql-security-packages
RUN curl --http1.1 --fail --show-error --silent --ipv4 --retry 2 --retry-all-errors \
    --retry-delay 2 --retry-max-time 180 --connect-timeout 20 --max-time 90 \
    --output /tmp/nodeaccess-libbrotli.rpm https://yum.oracle.com/repo/OracleLinux/OL9/baseos/latest/x86_64/getPackage/libbrotli-1.0.9-10.0.1.el9_8.x86_64.rpm \
    && echo "8c2f4ac5d65281f0be6468a1098e0bae6fc24098de88fa5177b08912aec282df  /tmp/nodeaccess-libbrotli.rpm" | sha256sum -c -

# Security revisions of the upstream images are fixed; installed OS updates are
# inventoried again in the release image scan.
FROM container-registry.oracle.com/mysql/community-server:8.4.12@sha256:7dcc4add9183664de3a214daf85a50c3ba6cccfd7534f700b6561bf5b41885be AS mysql
USER root
# mysql-shell is an administrative tool with a bundled Python environment, not
# required by mysqld/mysqldump or the application.
RUN microdnf remove -y mysql-shell && microdnf update -y && microdnf clean all \
    && groupmod -g 999 mysql && usermod -u 999 -g 999 mysql \
    && chown -R 999:999 /var/lib/mysql /var/lib/mysql-files /var/run/mysqld
# ELSA-2026-90495 fixes CVE-2026-111497; retain the mandatory OS update above.
# This reviewed RPM is x86_64. Repin if upstream installs a newer version; never downgrade.
COPY --from=mysql-security-packages /tmp/nodeaccess-libbrotli.rpm /tmp/nodeaccess-libbrotli.rpm
RUN rpm --checksig /tmp/nodeaccess-libbrotli.rpm \
    && rpm -Uvh --replacepkgs /tmp/nodeaccess-libbrotli.rpm \
    && rm /tmp/nodeaccess-libbrotli.rpm
# Preserve the UID/GID used by the previous Docker Official MySQL image.
USER 999:999

# Vector sets are not used by NodeAccess. Omit their code from the server.
FROM redis:8.2.13-alpine@sha256:c2f846a0f0768d6b8049518442de3de14b71e07e12a1450fcb2573602ac0dcf3 AS redis-source
USER root
WORKDIR /usr/src/redis
RUN apk add --no-cache build-base curl linux-headers openssl-dev
RUN curl --fail --silent --show-error --location --retry 3 --max-time 180 \
      https://download.redis.io/releases/redis-8.2.13.tar.gz -o redis.tar.gz \
    && echo '34b9e449ed87a2ff452ad703a52823248a2b5d14c4652d401d99a71e5f42dacf  redis.tar.gz' | sha256sum -c - \
    && tar -xzf redis.tar.gz --strip-components=1
# Match the official container's network defaults and jemalloc page sizes.
RUN set -eu; \
    sed -ri 's!^( *createBoolConfig[(]"protected-mode",.*, *)1( *,.*[)],)$!\10\2!' src/config.c; \
    grep -Eq '^ *createBoolConfig[(]"protected-mode",.*, *0 *,.*[)],$' src/config.c; \
    case "$(apk --print-arch)" in x86*) page=12 ;; *) page=16 ;; esac; \
    sed -i "s|cd jemalloc && ./configure |&--with-lg-page=$page --with-lg-hugepage=21 |" deps/Makefile; \
    make -C src -j2 BUILD_TLS=yes SKIP_VEC_SETS=yes redis-server; \
    strip src/redis-server; \
    src/redis-server --version

FROM redis:8.2.13-alpine@sha256:c2f846a0f0768d6b8049518442de3de14b71e07e12a1450fcb2573602ac0dcf3 AS redis
COPY --from=redis-source /usr/src/redis/src/redis-server /usr/local/bin/redis-server
RUN sed -i 's/dl-cdn.alpinelinux.org/dl-4.alpinelinux.org/g' /etc/apk/repositories \
    && apk upgrade --no-cache \
    && apk add --no-cache "busybox>=1.37.0-r24" "libssl3>=3.5.10-r0" "libcrypto3>=3.5.10-r0"
