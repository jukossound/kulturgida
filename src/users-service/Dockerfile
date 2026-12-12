FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /service
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate
USER node
EXPOSE 3000
CMD ["npm", "start"]
