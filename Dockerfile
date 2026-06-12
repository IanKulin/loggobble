FROM --platform=linux/amd64 node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p data
EXPOSE 3000
CMD ["node", "--strip-types", "--env-file=.env", "src/index.ts"]
