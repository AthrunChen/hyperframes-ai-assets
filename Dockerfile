FROM node:22-alpine
LABEL io.modelcontextprotocol.server.name="io.github.AthrunChen/hyperframes-ai-assets"
WORKDIR /app
COPY package.json ./
COPY bin ./bin
COPY src ./src
USER node
ENTRYPOINT ["node", "/app/bin/hyperframes-ai-assets.mjs", "mcp"]
