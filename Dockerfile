FROM node:26-alpine AS build
WORKDIR /usr/src
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server.js preferred.js preferred-catalog.json ./

FROM node:26-alpine
WORKDIR /usr/src
COPY --from=build /usr/src ./
ENV PORT=8080
CMD ["/usr/local/bin/node", "/usr/src/server.js"]
