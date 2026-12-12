FROM node:24-slim
WORKDIR /service
COPY package*.json ./
RUN npm ci
COPY . .
USER node
EXPOSE 8080
CMD ["node", "src/index.js"]
