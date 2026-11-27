# Development
FROM node:24.13-alpine3.23 AS dev
WORKDIR /app
ENV NODE_ENV=development
COPY package*.json ./
RUN npm ci
COPY src/ src/
COPY .env.production ./
CMD ["npm", "run", "dev"]

# Production
FROM node:24.13-alpine3.23 AS prod
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY src/ src/
COPY .env.production ./
USER node
CMD ["npm", "run", "start"]
