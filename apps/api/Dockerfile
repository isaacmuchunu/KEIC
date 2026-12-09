FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* && corepack enable && corepack prepare pnpm@9.15.9 --activate
COPY package.json ./
RUN pnpm install --no-frozen-lockfile
COPY prisma ./prisma
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
COPY scripts ./scripts
COPY lib ./lib
RUN pnpm prisma:generate && pnpm build && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["node","dist/main.js"]
