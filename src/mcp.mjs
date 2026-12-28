import readline from 'node:readline';
import { scanProject } from './scanner.mjs';
import { buildGenerationPlan, generateProjectAssets } from './generator.mjs';
import { MCP_PROMPTS, getMcpPrompt } from './prompts.mjs';

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'];
const DEFAULT_PROTOCOL_VERSION = '2025-03-26';

const SERVER_INFO = {
  name: 'hyperframes-ai-assets',
  version: '1.2.0'
};

export const MCP_TOOLS = [
  {
    name: 'scan_composition_assets',
    description: 'Scan a HyperFrames / HTML video project directory for assets.manifest.json and data-ai-prompt HTML slots.',
    annotations: {
      title: 'Scan HTML Composition AI Assets',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        project_dir: { type: 'string', description: 'Path to the composition directory.' }
      },
      required: ['project_dir']
    }
  },
  {
    name: 'plan_asset_generation',
    description: 'Compare declarative composition assets against .hyperframes-assets.lock.json to see which scenes need generation vs cache reuse.',
    annotations: {
      title: 'Plan AI Asset Generation',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        project_dir: { type: 'string', description: 'Path to the composition directory.' },
        force: { type: 'boolean', description: 'Force regeneration even when lockfile hashes match.' }
      },
      required: ['project_dir']
    }
  },
  {
    name: 'generate_composition_assets',
    description: 'Generate missing or updated composition visual assets via an OpenAI-compatible Images API (or dry_run SVG previews).',
    annotations: {
      title: 'Generate Composition Visual Assets',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        project_dir: { type: 'string', description: 'Path to the composition directory.' },
        dry_run: { type: 'boolean', description: 'Generate offline SVG preview placeholders without calling remote APIs.' },
        rewrite_html: { type: 'boolean', description: 'Update HTML img src attributes to match generated output paths.' },
        max_cost_usd: { type: 'number', minimum: 0.01, maximum: 500, description: 'Optional USD spending cap sent via X-Max-Cost header.' }
      },
      required: ['project_dir']
    }
  }
];

export async function handleMcpRequest(msg, deps = {}) {
  if (!msg || typeof msg !== 'object') return null;
  const { id, method, params } = msg;

  if (method === 'notifications/initialized') return null;

  if (method === 'initialize') {
    const requested = params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
      ? requested
      : DEFAULT_PROTOCOL_VERSION;
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: { tools: {}, prompts: { listChanged: false } },
        serverInfo: SERVER_INFO
      }
    };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS }
    };
  }

  if (method === 'prompts/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { prompts: MCP_PROMPTS }
    };
  }

  if (method === 'prompts/get') {
    const prompt = getMcpPrompt(params?.name, params?.arguments || {});
    if (!prompt) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown prompt: ${params?.name || ''}` }
      };
    }
    return {
      jsonrpc: '2.0',
      id,
      result: prompt
    };
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments || {};
    try {
      if (toolName === 'scan_composition_assets') {
        const slots = scanProject(args.project_dir);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ count: slots.length, slots }, null, 2) }] }
        };
      }
      if (toolName === 'plan_asset_generation') {
        const plan = buildGenerationPlan(args.project_dir, { force: Boolean(args.force) });
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(plan, null, 2) }] }
        };
      }
      if (toolName === 'generate_composition_assets') {
        const res = await generateProjectAssets(args.project_dir, {
          dryRun: Boolean(args.dry_run),
          rewriteHtml: Boolean(args.rewrite_html),
          maxCostUsd: args.max_cost_usd,
          fetchImpl: deps.fetchImpl
        });
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] }
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${toolName}` }
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: `Tool error: ${err.message}` }]
        }
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}

export function runMcpStdioServer(input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    const response = await handleMcpRequest(parsed);
    if (response) {
      output.write(JSON.stringify(response) + '\n');
    }
  });
}
