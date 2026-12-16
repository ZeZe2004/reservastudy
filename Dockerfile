# Imagem da ReservaStudy: servidor Node.js com base de dados SQLite (node:sqlite).
# Não há dependências de produção; a base fica fixada por digest para builds reprodutíveis.
FROM node:22-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    RESERVASTUDY_DB=/data/reservastudy.sqlite

COPY package.json ./
COPY server ./server
# dist/ é o resultado de "npm run build": index.html, src/ e version.json.
COPY dist ./

ARG APP_COMMIT=local
ENV APP_COMMIT=$APP_COMMIT

RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server/app.js"]
