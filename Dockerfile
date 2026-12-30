# The two npm stages are independent, so Docker runs them in parallel.
FROM node:24-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
# npm only skips an optional package that it cannot download, so check that sharp works.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && node -e "import('sharp')"

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json ./
COPY apps/tsconfig.build.json apps/
COPY apps/backend apps/backend
COPY databases databases
RUN npm run build

FROM node:24-alpine
# Security fixes that are newer than the base image. The app runs with node alone, so the
# package managers are removed: they bring their own vulnerable packages.
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production
WORKDIR /app
COPY package.json ./
COPY --from=dependencies /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY apps/frontend apps/frontend
USER node
EXPOSE 3100
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --start-interval=1s \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3100}/api/health/live" || exit 1
CMD ["node", "dist/apps/backend/src/server.js"]
