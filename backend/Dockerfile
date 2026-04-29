FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm install
 

COPY . .
RUN npx prisma generate

RUN npm run build 



FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production

ENV PORT=3000

COPY package*.json ./
RUN npm install --omit=dev 

COPY prisma ./prisma
RUN npx prisma generate


COPY --from=builder /app/dist ./dist

EXPOSE 3000

CMD ["node","dist/main.js"]
