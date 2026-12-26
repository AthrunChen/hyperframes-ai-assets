# HyperFrames AI Assets

[![Glama MCP Server Score](https://glama.ai/mcp/servers/AthrunChen/hyperframes-ai-assets/badges/score.svg)](https://glama.ai/mcp/servers/AthrunChen/hyperframes-ai-assets)
[![Official MCP Registry](https://img.shields.io/badge/MCP%20Registry-Active-2563eb)](https://registry.modelcontextprotocol.io/v0.1/servers?search=hyperframes-ai-assets)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-athrunchen-hyperframes-ai-assets-058ca50a/badge.svg)](https://www.tensorblock.co/mcp/servers/github-athrunchen-hyperframes-ai-assets-058ca50a)


Zero-dependency CLI, lockfile cache, MCP server, and Agent Skill that scans HTML video compositions ([HyperFrames](https://github.com/heygen-com/hyperframes) / Remotion / plain HTML-to-MP4) and generates consistent AI visual assets directly via OpenAI-compatible Images APIs.

> Runs on Node.js 20+ with **zero `npm install`** and defaults to [Ainestra Cloud](https://ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets) (`https://api.ainestracloud.com/v1` — unified OpenAI-compatible text + image + multimodal API; see [API docs](https://docs.ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets)), or any custom `--base-url`.

## Key Features

- **Declarative HTML & Manifest Scanning**: Reads `<img data-ai-prompt="..." data-ai-aspect="16:9">`, `<div data-ai-bg-prompt="..." data-ai-out="...">`, and `assets.manifest.json` with a shared `stylePrefix` to keep visual direction consistent across every scene.
- **Deterministic Lockfile Cache (`.hyperframes-assets.lock.json`)**: Hashes `prompt + stylePrefix + model + size + quality` via SHA-256 so re-running only regenerates scenes you edited — zero wasted image credits.
- **Instant Offline `--dry-run` Preview**: Generates crisp placeholder SVGs sized to exact video dimensions (`1536x1024`, `1024x1536`, `1024x1024`) and rewrites HTML links so you can test timing and layout before spending a cent.
- **Path-Traversal & HTTPS SSRF Guard**: Refuses any output path escaping the composition directory, locks MCP base URLs to operator env (`AINESTRA_BASE_URL`, HTTPS-only), and restricts remote image downloads to verified HTTPS hosts with `redirect: "error"`.
- **Per-Call Budget Cap & Idempotent Writes**: Supports optional `max_cost_usd` (`X-Max-Cost`) and sends deterministic `Idempotency-Key` headers on image generation requests.
- **Built-in MCP Server & Drop-in Agent Skill**: Ready for Claude Code, Codex CLI, and Cursor (`skills/hyperframes-ai-assets/SKILL.md`).

## Quick Start (No npm Registry Required)

```bash
# 1. Scaffold a 3-scene HyperFrames-compatible demo composition
npx -y github:AthrunChen/hyperframes-ai-assets scaffold ./my-video

# 2. Preview offline with zero API calls (generates sized SVG placeholders)
npx -y github:AthrunChen/hyperframes-ai-assets generate ./my-video --dry-run --rewrite-html

# 3. Inspect what needs live generation vs cached reuse
npx -y github:AthrunChen/hyperframes-ai-assets plan ./my-video

# 4. Generate real images via Ainestra Cloud (or any OpenAI-compatible gateway)
AINESTRA_API_KEY="<YOUR_API_KEY>" \
  npx -y github:AthrunChen/hyperframes-ai-assets generate ./my-video
```

Or clone and run directly with Node.js 20+:

```bash
git clone https://github.com/AthrunChen/hyperframes-ai-assets.git
cd hyperframes-ai-assets
node bin/hyperframes-ai-assets.mjs scaffold ./demo
node bin/hyperframes-ai-assets.mjs generate ./demo --dry-run --rewrite-html
```

## Declarative HTML & Manifest Syntax

### Option A: `assets.manifest.json` (Shared Style Lock)

```json
{
  "stylePrefix": "Clean editorial motion-graphics frame, subtle studio lighting",
  "model": "gpt-image-2.6-sunburst",
  "aspect": "16:9",
  "assets": [
    {
      "id": "scene-intro-hero",
      "out": "assets/scene-intro-hero.png",
      "prompt": "Glowing glass prism refracting light beams over deep obsidian slate"
    }
  ]
}
```

### Option B: Inline HTML Attributes

```html
<img
  id="scene-intro-hero"
  src="assets/scene-intro-hero.png"
  data-ai-prompt="Glowing glass prism refracting light beams over deep obsidian slate"
  data-ai-aspect="16:9"
  data-ai-model="gpt-image-2.6-sunburst"
/>
```

## MCP Server Configuration (Official MCP Registry & `.mcpb` Bundle)

Published on the **Official MCP Registry** as `io.github.AthrunChen/hyperframes-ai-assets` ([registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io/v0.1/servers?search=hyperframes-ai-assets)) with a one-click SHA-256 verified `.mcpb` Desktop Extension bundle on [GitHub Releases](https://github.com/AthrunChen/hyperframes-ai-assets/releases/latest).

Expose `scan_composition_assets`, `plan_asset_generation`, and `generate_composition_assets` (MCP `2025-03-26` with full tool annotations) to Claude Code, Codex, or Cursor:

```json
{
  "mcpServers": {
    "hyperframes-ai-assets": {
      "command": "npx",
      "args": ["-y", "github:AthrunChen/hyperframes-ai-assets", "mcp"]
    }
  }
}
```

## Agent Skill Installation (`SKILL.md`)

Install the bundled [Agent Skill](./skills/hyperframes-ai-assets/SKILL.md) in **Claude Code**, **Codex**, or **Cursor**:

```bash
git clone https://github.com/AthrunChen/hyperframes-ai-assets.git /tmp/hyperframes-ai-assets
mkdir -p ~/.claude/skills/hyperframes-ai-assets
cp /tmp/hyperframes-ai-assets/skills/hyperframes-ai-assets/SKILL.md ~/.claude/skills/hyperframes-ai-assets/SKILL.md
```

For Codex CLI, copy `SKILL.md` into `~/.codex/skills/hyperframes-ai-assets/SKILL.md`; for Cursor, place it under `.cursor/skills/hyperframes-ai-assets/SKILL.md`.


### Docker (GHCR)

Run the published multi-arch (`linux/amd64`, `linux/arm64`) OCI container image directly:

```bash
docker run --rm -i -e AINESTRA_API_KEY="sk-your-key" ghcr.io/athrunchen/hyperframes-ai-assets:latest
```

## Testing

```bash
npm test
```

All tests run offline against a local mock OpenAI Images HTTP server using Node's built-in `node:test`.

## Related Open-Source Tools

- [multi-agent-gateway-starter](https://github.com/AthrunChen/multi-agent-gateway-starter) — Polyglot Python/TS starter kit & CLI for OpenAI Agents SDK, LangGraph, Pydantic AI, Vercel AI SDK & Anthropic SDK
- [toonflow-media-bridge](https://github.com/AthrunChen/toonflow-media-bridge) — Unified Text/Image/Video bridge & MCP server for Toonflow AI short-drama workflows
- [agent-eval-matrix](https://github.com/AthrunChen/agent-eval-matrix) — Multi-model LLM eval harness with 4 deterministic graders and best-value cost-savings routing
- [llm-gateway-smoke](https://github.com/AthrunChen/llm-gateway-smoke) — Multi-protocol conformance, SSE TTFT & failover smoke verifier with JUnit XML CI reports
- [prompt-cache-radar](https://github.com/AthrunChen/prompt-cache-radar) — Local diagnostic proxy & MCP server inspecting Anthropic/OpenAI prompt cache hit rates and prefix drift
- [mcp-tool-token-budget](https://github.com/AthrunChen/mcp-tool-token-budget) — CLI & MCP server auditing MCP tool schemas for context-window token bloat and CI budgets
- [coding-agent-env-setup](https://github.com/AthrunChen/coding-agent-env-setup) — One-command config doctor for Claude Code, Codex, Cline, and OpenCode
- [ai-model-price-bench](https://github.com/AthrunChen/ai-model-price-bench) — Real-time LLM pricing & latency benchmarking CLI
- [ainestra-multimodal-mcp](https://github.com/AthrunChen/ainestra-multimodal-mcp) — MCP server for unified image, video, music, and 3D generation
- [ainestra-cli](https://github.com/AthrunChen/ainestra-cli) — Terminal CLI for multi-vendor LLM chat and multimodal workflows
- [storyboard-asset-kit](https://github.com/AthrunChen/storyboard-asset-kit) — Multimodal storyboard-to-video asset pipeline CLI
## License

MIT © 2026 AthrunChen
