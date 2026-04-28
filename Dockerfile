FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY shared ./shared
COPY services ./services
COPY web ./web
COPY scripts ./scripts

EXPOSE 3000
CMD ["node", "web/server.js"]
