FROM node:24-alpine AS base
RUN npm install -g pnpm@latest

FROM base AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
ENV NODE_OPTIONS=--max-old-space-size=640 CI=true
RUN pnpm install
COPY . .
RUN pnpm run build
RUN pnpm prune --prod

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=127.0.0.1
ENV PORT=4822
ENV TZ=Asia/Kolkata
ENV DATABASE_PATH=/data/habitvault.db
RUN mkdir -p /data && chmod 700 /data && chown -R node:node /data /app
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
USER node
ENV NODE_OPTIONS=--max-old-space-size=160
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:4822/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server/index.js"]
