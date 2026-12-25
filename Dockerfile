FROM node:22-alpine
LABEL org.opencontainers.image.source="https://github.com/AthrunChen/hyperframes-ai-assets" \
      org.opencontainers.image.description="Zero-dependency CLI, lockfile cache, Agent Skill, and stdio MCP server generating AI visual assets for HyperFrames and HTML video compositions" \
      org.opencontainers.image.licenses="MIT" \
      io.modelcontextprotocol.server.name="io.github.AthrunChen/hyperframes-ai-assets"
WORKDIR /app
COPY package.json ./
COPY bin ./bin
COPY src ./src
USER node
ENTRYPOINT ["node", "/app/bin/hyperframes-ai-assets.mjs", "mcp"]
