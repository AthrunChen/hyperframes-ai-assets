---
name: hyperframes-ai-assets
description: Generate and cache deterministic AI visual assets for HyperFrames / HTML video compositions using OpenAI-compatible Images APIs.
license: MIT
---

# HyperFrames AI Assets Skill

Use this skill when building or iterating on an HTML-to-MP4 video composition (such as [HyperFrames](https://github.com/heygen-com/hyperframes) or Remotion) that needs consistent generated backdrops, hero visuals, or scene keyframes.

## Workflow

1. **Declare slots** either in `assets.manifest.json` (recommended when locking a shared `stylePrefix` across all scenes) or directly on HTML tags via `data-ai-prompt="..."` and `data-ai-aspect="16:9"`.
2. **Preview offline first (zero cost)**:
   ```bash
   npx -y github:AthrunChen/hyperframes-ai-assets generate . --dry-run --rewrite-html
   ```
3. **Check lockfile plan** before spending credits:
   ```bash
   npx -y github:AthrunChen/hyperframes-ai-assets plan .
   ```
4. **Generate live assets** with an OpenAI-compatible key (e.g. `AINESTRA_API_KEY` against `https://api.ainestracloud.com/v1`):
   ```bash
   AINESTRA_API_KEY="<YOUR_KEY>" npx -y github:AthrunChen/hyperframes-ai-assets generate .
   ```
5. **Re-run safely**: unchanged scenes stay cached in `.hyperframes-assets.lock.json` and are skipped automatically.
