FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY *.mjs *.js *.html *.css *.svg *.webmanifest ./
COPY agent/guards.mjs ./agent/guards.mjs
USER node
RUN node --test core.test.mjs
ENV DB_PATH=/data/loot.sqlite
EXPOSE 3000
CMD ["node","server.mjs"]
