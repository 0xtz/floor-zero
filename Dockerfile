FROM oven/bun:1.5-slim AS builder

WORKDIR /app

COPY site/package.json site/bun.lock ./site/
RUN bun install --cwd site --frozen-lockfile

COPY game/web ./game/web
COPY site ./site

RUN bun run --cwd site build

FROM oven/bun:1.5-slim AS runner

WORKDIR /app/site

ENV NODE_ENV=production
ENV PORT=8080

COPY --chown=bun:bun site/package.json site/bun.lock ./
RUN bun install --frozen-lockfile --production && chown -R bun:bun /app/site/node_modules

COPY --from=builder --chown=bun:bun /app/site/dist ./dist
COPY --from=builder --chown=bun:bun /app/site/server.ts /app/site/static_files.ts ./
# server.ts runs as it is, with the files and rooms next to it
COPY --from=builder --chown=bun:bun /app/site/src ./src

USER bun

EXPOSE 8080

CMD ["bun", "server.ts"]
