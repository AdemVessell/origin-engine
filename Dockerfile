# Optional. The supported path is: npm install && npm test && npm start
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
EXPOSE 4317
CMD ["npm", "start"]
