FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --chown=node:node server.mjs worker.mjs schema.sql ./
USER node
ENV HOST=0.0.0.0 PORT=3400 DB_PATH=/data/registrations.sqlite
CMD ["node", "server.mjs"]
