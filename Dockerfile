FROM node:22-alpine
WORKDIR /app
COPY *.zip app.zip
RUN unzip -o app.zip && npm install --omit=dev
ENV NODE_ENV=production
CMD ["node", "server.js"]
