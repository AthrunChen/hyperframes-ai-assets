# HyperFrames AI Assets（中文指南）

[English](./README.md) | **简体中文**

[![Glama MCP Server Score](https://glama.ai/mcp/servers/AthrunChen/hyperframes-ai-assets/badges/score.svg)](https://glama.ai/mcp/servers/AthrunChen/hyperframes-ai-assets)
[![Official MCP Registry](https://img.shields.io/badge/MCP%20Registry-Active-2563eb)](https://registry.modelcontextprotocol.io/v0.1/servers?search=hyperframes-ai-assets)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-athrunchen-hyperframes-ai-assets-058ca50a/badge.svg)](https://www.tensorblock.co/mcp/servers/github-athrunchen-hyperframes-ai-assets-058ca50a)

零依赖 CLI、确定性锁文件缓存、官方 MCP Server（含 3 套预算守护制作提示词）与 Agent Skill，专门扫描 HTML5 视频合成项目（[HyperFrames](https://github.com/heygen-com/hyperframes) / Remotion / HTML-to-MP4）并通过统一 OpenAI 兼容图像接口生成风格一致的多场景视觉素材。

> Node.js 20+ 开箱即用（零 `npm install`），默认接入 [Ainestra Cloud](https://ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets)（`https://api.ainestracloud.com/v1` — 统一多模型文本、生图与多模态接口；详见[接口文档](https://docs.ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets)），亦支持通过 `--base-url` 指向任意 OpenAI 兼容端点。

## 为什么选择它

- **声明式多场景扫描与统一画风锁（`stylePrefix`）**：自动读取 `assets.manifest.json` 与 HTML `data-ai-prompt` 节点，确保整条视频所有镜头光影与色调一致。
- **SHA-256 锁文件增量缓存（`.hyperframes-assets.lock.json`）**：改动哪一镜只重绘哪一镜，未改动镜头 0 额外费用。
- **零成本离线 `--dry-run` 排版预览**：无需 API Key 先生成精准比例 SVG 占位图（16:9 / 9:16 / 1:1），核对镜头节奏后再一键出实图。
- **安全与成本护栏**：路径穿越拦截、HTTPS 域名白名单与禁止跨站重定向防 SSRF，支持单次 `max_cost_usd`（`X-Max-Cost`）预算封顶与幂等 `Idempotency-Key`。

## 开箱即用 1-Click 制作模板（`templates/`）

直接复制模板目录即可离线预览，填入 `AINESTRA_API_KEY` 立即批量产出实图：

| 模板目录 | 画面比例 | 镜头数 | 适用场景 |
| --- | --- | --- | --- |
| [`templates/product-launch-reel/`](./templates/product-launch-reel/) | `16:9` | 6 镜 | SaaS / 硬件新品发布宣传片（统一暗调工业美学 `stylePrefix`） |
| [`templates/short-drama-vertical-9x16/`](./templates/short-drama-vertical-9x16/) | `9:16` | 6 镜 | 竖屏短剧分镜与角色光影锁定（单镜修改增量重绘） |

```bash
# 1. 复制任一模板并零成本离线预览
cp -r templates/short-drama-vertical-9x16 ./my-episode
node bin/hyperframes-ai-assets.mjs generate ./my-episode --dry-run --rewrite-html

# 2. 填入 Ainestra API Key 一键出实图（附单次预算上限保护）
AINESTRA_API_KEY="<YOUR_API_KEY>" \
  node bin/hyperframes-ai-assets.mjs generate ./my-episode --max-cost-usd 1.0
```

> 获取统一 API Key：[注册 Ainestra Cloud](https://ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets) · [查看公开模型定价](https://ainestracloud.com/zh-hans/pricing/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets)

## MCP 内置 3 套预算守护 Studio 提示词（`prompts/list`）

已在 **Official MCP Registry** 正式上架（`io.github.AthrunChen/hyperframes-ai-assets`），支持 MCP `2025-03-26` 协议的 **3 个工具** + **3 套一键工作流提示词**：

- `product_launch_reel_studio`：6 镜 16:9 新品发布片制作流（先 `dry_run` 校验，再限额实图渲染）。
- `short_drama_storyboard_composition`：9:16 竖屏短剧分镜流（锁定角色与色温，基于锁文件增量重绘）。
- `ecommerce_lookbook_grid_video`：5 镜电商种草/画册视频素材流（含价格/CTA 留白构图约束）。

## 一键粘贴客户端配置（`configs/`）

- Claude Desktop：[`configs/claude-desktop.json`](./configs/claude-desktop.json)
- Cursor：[`configs/cursor-mcp.json`](./configs/cursor-mcp.json)
- Cline：[`configs/cline-mcp.json`](./configs/cline-mcp.json)
- Docker 多架构容器（GHCR `linux/amd64` + `linux/arm64`）：[`configs/docker-ghcr-mcp.json`](./configs/docker-ghcr-mcp.json)

## 离线单测

```bash
npm test
```

## 协议

MIT © 2026 AthrunChen
