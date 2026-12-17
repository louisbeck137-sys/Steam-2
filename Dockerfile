# Build the Vite frontend.
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node . .
RUN npm install
RUN npm run build

# Run the Node.js API and serve the frontend from the same origin.
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node server.mjs ./server.mjs
COPY --chown=node:node api/handler.ts ./api/handler.ts

USER node
EXPOSE 8080
CMD ["node", "--experimental-strip-types", "server.mjs"]
