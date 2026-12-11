FROM node:22-alpine

WORKDIR /app

# 僅複製套件清單並安裝依賴（不使用嚴格 lockfile 比對以兼容新增套件）
COPY package.json ./
RUN npm install --no-audit --no-fund

# 複製原始碼與組態並建置 TypeScript
COPY tsconfig.json ./
COPY migrations ./migrations
COPY src ./src
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "dist/server.js"]
