FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3333 GAMES_DIR=/games HUB_DATA=/data
COPY --chown=node:node package.json server.js blurbs.json ./
COPY --chown=node:node public ./public
RUN mkdir -p /data /games && chown node:node /data
USER node
VOLUME /data
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3333/healthz || exit 1
CMD ["node", "server.js"]
