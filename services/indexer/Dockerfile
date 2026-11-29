FROM node:22-bookworm-slim AS builder

WORKDIR /app

RUN npm install --global pnpm@11.29.0

COPY . .

RUN pnpm install --frozen-lockfile --filter @prediction-perps/indexer...

RUN pnpm --filter @prediction-perps/pm-amm-sdk build

RUN pnpm --filter @prediction-perps/indexer build


FROM node:22-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production

# Root pnpm virtual store and dependencies
COPY --from=builder /app/node_modules ./node_modules

# Indexer package and its pnpm dependency links
COPY --from=builder /app/services/indexer/package.json \
  ./services/indexer/package.json

COPY --from=builder /app/services/indexer/node_modules \
  ./services/indexer/node_modules

COPY --from=builder /app/services/indexer/dist \
  ./services/indexer/dist

# Workspace SDK and its dependencies
COPY --from=builder /app/packages/pm-amm-sdk/package.json \
  ./packages/pm-amm-sdk/package.json

COPY --from=builder /app/packages/pm-amm-sdk/node_modules \
  ./packages/pm-amm-sdk/node_modules

COPY --from=builder /app/packages/pm-amm-sdk/dist \
  ./packages/pm-amm-sdk/dist

CMD ["node", "--enable-source-maps", "services/indexer/dist/index.js"]
