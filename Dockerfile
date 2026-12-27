FROM node:22-bookworm-slim
WORKDIR /opt/fieldwork
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
COPY scripts/init.mjs ./scripts/
COPY templates ./templates/
RUN mkdir -p src/lib && npm ci --no-fund --no-audit
COPY . .
RUN mkdir -p .local && chown -R node:node /opt/fieldwork
USER node
EXPOSE 3415
CMD ["sh","-c","npm run build && exec node --import tsx scripts/serve.ts"]
