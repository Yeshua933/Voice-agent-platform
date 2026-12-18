# One image for the agent, portal and scoring worker (deploy/docker-compose.prod.yml picks the command).
# The workspace packages export TypeScript, so services run through tsx, as in development.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/agent/package.json apps/agent/
COPY apps/portal/package.json apps/portal/
COPY apps/worker/package.json apps/worker/
COPY packages/agent-ui/package.json packages/agent-ui/
COPY packages/billing/package.json packages/billing/
COPY packages/context/package.json packages/context/
COPY packages/db/package.json packages/db/
COPY packages/docs-portal/package.json packages/docs-portal/
COPY packages/fake-realtime/package.json packages/fake-realtime/
COPY packages/fake-stripe/package.json packages/fake-stripe/
COPY packages/mail/package.json packages/mail/
COPY packages/scoring/package.json packages/scoring/
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build -w @vap/portal

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000 3300
CMD ["node", "--import", "tsx", "apps/agent/src/server.ts"]
