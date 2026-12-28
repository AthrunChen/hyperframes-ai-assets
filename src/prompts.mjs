export const MCP_PROMPTS = [
  {
    name: 'product_launch_reel_studio',
    title: '6-Scene Product Launch Reel (16:9)',
    description:
      'Budget-guarded 6-scene 16:9 HyperFrames product launch video asset workflow using shared stylePrefix lockfile caching and dry-run preview first.',
    arguments: [
      {
        name: 'project_dir',
        description: 'Target HyperFrames composition directory (e.g. ./templates/product-launch-reel).',
        required: true
      },
      {
        name: 'product_brief',
        description: 'Short product pitch, visual tone, and key scenes to feature.',
        required: true
      },
      {
        name: 'max_cost_usd',
        description: 'Optional per-call USD budget cap passed as X-Max-Cost (default: 0.80).',
        required: false
      }
    ]
  },
  {
    name: 'short_drama_storyboard_composition',
    title: 'Vertical Short-Drama Storyboard (9:16)',
    description:
      'Consistent 9:16 vertical short-drama episode storyboard pipeline with locked character/lighting stylePrefix and SHA-256 delta regeneration.',
    arguments: [
      {
        name: 'project_dir',
        description: 'Target vertical composition directory (e.g. ./templates/short-drama-vertical-9x16).',
        required: true
      },
      {
        name: 'episode_premise',
        description: 'Episode hook, lead character look, setting, and climax beat.',
        required: true
      },
      {
        name: 'max_cost_usd',
        description: 'Optional per-call USD budget cap passed as X-Max-Cost (default: 1.00).',
        required: false
      }
    ]
  },
  {
    name: 'ecommerce_lookbook_grid_video',
    title: 'E-Commerce Promo & Lookbook Video Assets',
    description:
      'High-conversion studio product photography and lifestyle background asset workflow for HTML-to-MP4 social ads.',
    arguments: [
      {
        name: 'project_dir',
        description: 'Target composition directory.',
        required: true
      },
      {
        name: 'sku_summary',
        description: 'Product SKU details, materials, colorways, and target social aspect ratio (9:16 or 1:1).',
        required: true
      },
      {
        name: 'max_cost_usd',
        description: 'Optional per-call USD budget cap passed as X-Max-Cost (default: 0.60).',
        required: false
      }
    ]
  }
];

function parseBudget(raw, fallback) {
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0.01 && n <= 500) {
    return Number(n.toFixed(2));
  }
  return fallback;
}

export function getMcpPrompt(name, args = {}) {
  const promptDef = MCP_PROMPTS.find((p) => p.name === name);
  if (!promptDef) return null;

  const projectDir = String(args.project_dir || './my-video').trim() || './my-video';

  if (name === 'product_launch_reel_studio') {
    const brief = String(args.product_brief || 'AI developer workstation launch reel').trim();
    const budget = parseBudget(args.max_cost_usd, 0.8);
    return {
      description: promptDef.description,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Build a consistent 6-scene 16:9 HyperFrames product launch reel in \`${projectDir}\` for: ${brief}.`,
              '',
              'Follow this exact cost-safe workflow using the hyperframes-ai-assets MCP tools:',
              `1. Call \`scan_composition_assets\` with \`{"project_dir": "${projectDir}"}\` to inspect existing manifest and HTML slots.`,
              `2. Keep a single shared \`stylePrefix\` in \`assets.manifest.json\` (default model \`gpt-image-2.6-sunburst\`, aspect \`16:9\`) across all 6 scenes so typography, lighting, and palette stay cohesive.`,
              `3. Call \`generate_composition_assets\` first with \`{"project_dir": "${projectDir}", "dry_run": true, "rewrite_html": true}\` to verify layout and timing offline at zero cost.`,
              `4. Call \`plan_asset_generation\` with \`{"project_dir": "${projectDir}"}\` to confirm exact pending scene count vs lockfile cache hits.`,
              `5. Once approved, call \`generate_composition_assets\` with \`{"project_dir": "${projectDir}", "dry_run": false, "max_cost_usd": ${budget}}\` (uses AINESTRA_API_KEY from operator env; get a key at https://ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets).`
            ].join('\n')
          }
        }
      ]
    };
  }

  if (name === 'short_drama_storyboard_composition') {
    const premise = String(args.episode_premise || 'Cyberpunk rain-soaked rooftop confrontation').trim();
    const budget = parseBudget(args.max_cost_usd, 1.0);
    return {
      description: promptDef.description,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Produce a 9:16 vertical short-drama storyboard composition in \`${projectDir}\` for: ${premise}.`,
              '',
              'Follow this exact lockfile-cached workflow:',
              `1. Call \`scan_composition_assets\` on \`${projectDir}\` to inspect all declared vertical \`9:16\` shots.`,
              '2. Lock character wardrobe, lens focal length, and color grading inside the manifest `stylePrefix` (model `gpt-image-2.6-sunburst` or `nano-banana-3`) so iterating one beat never breaks continuity.',
              `3. Preview offline with \`generate_composition_assets\` (\`dry_run: true, rewrite_html: true\`), then verify delta regeneration with \`plan_asset_generation\`.`,
              `4. Render final frames with \`generate_composition_assets\` (\`dry_run: false, max_cost_usd: ${budget}\`) using Ainestra Cloud (https://ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets). After editing any single beat, re-run \`plan_asset_generation\` so unchanged shots reuse \`.hyperframes-assets.lock.json\`.`
            ].join('\n')
          }
        }
      ]
    };
  }

  if (name === 'ecommerce_lookbook_grid_video') {
    const sku = String(args.sku_summary || 'Minimalist ceramic pour-over coffee set in matte sage').trim();
    const budget = parseBudget(args.max_cost_usd, 0.6);
    return {
      description: promptDef.description,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Create a 5-scene e-commerce lookbook HTML video composition in \`${projectDir}\` showcasing: ${sku}.`,
              '',
              'Execution steps:',
              `1. Run \`scan_composition_assets\` on \`${projectDir}\` and check every hero, detail macro, lifestyle background, and CTA backdrop slot.`,
              '2. Enforce clean studio lighting and negative-space framing for price/CTA overlays via `stylePrefix` in `assets.manifest.json`.',
              `3. Run \`generate_composition_assets\` with \`dry_run: true\` first to validate safe-area overlays in HTML preview.`,
              `4. Run \`plan_asset_generation\` and then render live assets with \`generate_composition_assets\` (\`dry_run: false, max_cost_usd: ${budget}\`) via Ainestra Cloud (https://ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets).`
            ].join('\n')
          }
        }
      ]
    };
  }

  return null;
}
