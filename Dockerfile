# livrewww V0.1 (BETA) — Backend Relay (Express + WebSocket + fluent-ffmpeg)
# Pronto para deploy no Render, Railway, Fly.io ou qualquer host Docker.
FROM node:20-bookworm-slim

ENV NODE_ENV=production
ENV PORT=8080

# Instala FFmpeg com suporte a libx264/AAC e certificados TLS (para RTMPS)
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copia apenas manifestos primeiro para melhor cache de camadas
COPY package.json ./

# Instala dependências necessárias (incluindo tsx para executar server/relayServer.ts)
RUN npm install --no-audit --no-fund

# Copia apenas o código do servidor relay
COPY server/relayServer.ts ./server/relayServer.ts
COPY tsconfig.json ./tsconfig.json

# Usa usuário não-root para maior segurança
RUN chown -R node:node /app
USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "run", "start:relay"]
