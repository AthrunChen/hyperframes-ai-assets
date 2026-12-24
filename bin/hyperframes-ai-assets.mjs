#!/usr/bin/env node
import { scanProject } from '../src/scanner.mjs';
import { buildGenerationPlan, generateProjectAssets } from '../src/generator.mjs';
import { scaffoldComposition } from '../src/scaffold.mjs';
import { runMcpStdioServer } from '../src/mcp.mjs';

const VERSION = '1.0.0';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function printHelp() {
  console.log(`hyperframes-ai-assets v${VERSION}
Declarative AI visual asset generator, lockfile cache, and MCP server for HyperFrames / HTML video compositions.

USAGE
  hyperframes-ai-assets scaffold <dir>
  hyperframes-ai-assets scan [dir] [--json]
  hyperframes-ai-assets plan [dir] [--force] [--json]
  hyperframes-ai-assets generate [dir] [--dry-run] [--force] [--rewrite-html] [--base-url https://api.ainestracloud.com/v1]
  hyperframes-ai-assets mcp

ENVIRONMENT
  AINESTRA_API_KEY (or OPENAI_API_KEY)   Bearer token for live image generation
  AINESTRA_BASE_URL (or OPENAI_BASE_URL) Default: https://api.ainestracloud.com/v1
`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || 'help';

  if (args.version || cmd === '--version' || cmd === '-v') {
    console.log(VERSION);
    return;
  }
  if (cmd === 'help' || args.help || cmd === '--help') {
    printHelp();
    return;
  }

  if (cmd === 'mcp') {
    runMcpStdioServer();
    return;
  }

  if (cmd === 'scaffold') {
    const dir = args._[1] || './demo-composition';
    const out = scaffoldComposition(dir);
    console.log(`Scaffolded HyperFrames composition in ${out.targetDir}`);
    for (const f of out.files) console.log(`  - ${f}`);
    return;
  }

  const targetDir = args._[1] || '.';

  if (cmd === 'scan') {
    const slots = scanProject(targetDir);
    if (args.json) {
      console.log(JSON.stringify(slots, null, 2));
    } else {
      console.log(`Found ${slots.length} declarative AI asset slot(s) in ${targetDir}:`);
      for (const s of slots) {
        console.log(`  - [${s.id}] ${s.outputRelPath} (${s.model}, ${s.size}) <- ${s.source}`);
      }
    }
    return;
  }

  if (cmd === 'plan') {
    const plan = buildGenerationPlan(targetDir, { force: Boolean(args.force) });
    if (args.json) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      console.log(`Plan for ${plan.projectDir}: ${plan.toGenerate} to generate, ${plan.toSkip} cached`);
      for (const item of plan.items) {
        console.log(`  - [${item.action.toUpperCase()}] ${item.id} -> ${item.outputRelPath} (${item.reason})`);
      }
    }
    return;
  }

  if (cmd === 'generate') {
    const result = await generateProjectAssets(targetDir, {
      dryRun: Boolean(args['dry-run']),
      force: Boolean(args.force),
      rewriteHtml: Boolean(args['rewrite-html']),
      baseUrl: args['base-url'] ? String(args['base-url']) : undefined
    });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
