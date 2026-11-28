FROM node:24-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@11
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
# SvelteKit validates env vars at build time; the real values are read at runtime.
RUN DATABASE_URL=:memory: ORIGIN=http://localhost:3000 \
	BETTER_AUTH_SECRET=build-placeholder-secret-at-least-32-characters \
	pnpm run build && pnpm prune --prod

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV DATABASE_URL=/data/squim.db
RUN mkdir /data && chown node:node /data
VOLUME /data
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY package.json ./
COPY drizzle ./drizzle
COPY scripts/migrate.mjs ./scripts/
USER node
EXPOSE 3000
CMD ["sh", "-c", "node scripts/migrate.mjs && exec node build"]
