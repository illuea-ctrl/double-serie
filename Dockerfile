FROM node:20-alpine
WORKDIR /app
COPY server.js game.js index.html ./
COPY fonts ./fonts
ENV PORT=3000 DATA_DIR=/data
VOLUME /data
EXPOSE 3000
CMD ["node", "server.js"]
