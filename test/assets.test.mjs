import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { resolveSafeAssetPath, scanProject } from '../src/scanner.mjs';
import {
  buildGenerationPlan,
  generateProjectAssets,
  LOCKFILE_NAME,
  validateApiBaseUrl,
  validateDownloadUrl
} from '../src/generator.mjs';
import { scaffoldComposition } from '../src/scaffold.mjs';
import { handleMcpRequest } from '../src/mcp.mjs';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hf-assets-'));
}

test('resolveSafeAssetPath rejects path traversal outside project root', () => {
  const root = makeTempDir();
  try {
    assert.throws(() => resolveSafeAssetPath(root, '../../etc/passwd'), /outside project root/i);
    assert.throws(() => resolveSafeAssetPath(root, '../escape.png'), /outside project root/i);
    const ok = resolveSafeAssetPath(root, 'assets/hero.png');
    assert.equal(ok.relPath, 'assets/hero.png');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('scaffoldComposition + scanProject discovers manifest and HTML slots with style lock', () => {
  const dir = makeTempDir();
  try {
    scaffoldComposition(dir);
    const slots = scanProject(dir);
    assert.equal(slots.length, 3);
    assert.equal(slots[0].id, 'scene-intro-hero');
    assert.equal(slots[0].size, '1536x1024');
    assert.ok(slots[0].fullPrompt.includes('Clean editorial motion-graphics frame'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('dry-run generates valid placeholder SVGs and rewrites HTML img src when requested', async () => {
  const dir = makeTempDir();
  try {
    scaffoldComposition(dir);
    const result = await generateProjectAssets(dir, { dryRun: true, rewriteHtml: true });
    assert.equal(result.generated, 3);
    assert.equal(result.skipped, 0);

    const svgPath = path.join(dir, 'assets/scene-intro-hero.svg');
    assert.ok(fs.existsSync(svgPath));
    assert.ok(fs.readFileSync(svgPath, 'utf8').includes('<svg'));

    const updatedHtml = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.ok(updatedHtml.includes('src="assets/scene-intro-hero.svg"'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('live generation against mock OpenAI Images API writes assets, caches in lockfile, and invalidates on prompt change', async () => {
  const dir = makeTempDir();
  const requests = [];
  const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      if (req.url === '/v1/images/generations' && req.method === 'POST') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        requests.push({ auth: req.headers.authorization, body });
        if (requests.length === 1) {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ data: [{ b64_json: fakePng.toString('base64') }] }));
        } else {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ data: [{ url: `http://127.0.0.1:${server.address().port}/download.png` }] }));
        }
        return;
      }
      if (req.url === '/download.png') {
        res.writeHead(200, { 'content-type': 'image/png' });
        res.end(fakePng);
        return;
      }
      res.writeHead(404);
      res.end();
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;

  try {
    fs.writeFileSync(
      path.join(dir, 'index.html'),
      `<img id="hero" src="assets/hero.png" data-ai-prompt="Neon skyline" data-ai-aspect="16:9" />
       <div id="bg" data-ai-bg-prompt="Minimal dark grid" data-ai-out="assets/bg.png" data-ai-aspect="9:16"></div>`
    );

    const run1 = await generateProjectAssets(dir, {
      baseUrl,
      apiKey: 'test-token-123',
      maxCostUsd: 0.5,
      allowLoopbackHttp: true
    });
    assert.equal(run1.generated, 2);
    assert.equal(run1.skipped, 0);
    assert.equal(requests.length, 2);
    assert.equal(requests[0].auth, 'Bearer test-token-123');
    assert.equal(requests[0].body.size, '1536x1024');
    assert.equal(requests[1].body.size, '1024x1536');
    assert.ok(fs.existsSync(path.join(dir, LOCKFILE_NAME)));
    assert.deepEqual(fs.readFileSync(path.join(dir, 'assets/hero.png')), fakePng);
    assert.deepEqual(fs.readFileSync(path.join(dir, 'assets/bg.png')), fakePng);

    // Second run skips both cached assets with zero API calls
    const plan2 = buildGenerationPlan(dir);
    assert.equal(plan2.toGenerate, 0);
    assert.equal(plan2.toSkip, 2);
    const run2 = await generateProjectAssets(dir, {
      baseUrl,
      apiKey: 'test-token-123',
      allowLoopbackHttp: true
    });
    assert.equal(run2.generated, 0);
    assert.equal(run2.skipped, 2);
    assert.equal(requests.length, 2);

    // Editing one prompt invalidates only that scene
    fs.writeFileSync(
      path.join(dir, 'index.html'),
      `<img id="hero" src="assets/hero.png" data-ai-prompt="Sunrise over mountains" data-ai-aspect="16:9" />
       <div id="bg" data-ai-bg-prompt="Minimal dark grid" data-ai-out="assets/bg.png" data-ai-aspect="9:16"></div>`
    );
    const plan3 = buildGenerationPlan(dir);
    assert.equal(plan3.toGenerate, 1);
    assert.equal(plan3.toSkip, 1);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP JSON-RPC handlers scan, plan, and dry-run generate composition assets', async () => {
  const dir = makeTempDir();
  try {
    scaffoldComposition(dir);
    const init = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
    assert.equal(init.result.serverInfo.name, 'hyperframes-ai-assets');
    assert.equal(init.result.protocolVersion, '2025-03-26');
    const list = await handleMcpRequest({ jsonrpc: '2.0', id: 10, method: 'tools/list' });
    assert.equal(list.result.tools.length, 3);
    for (const tool of list.result.tools) {
      assert.ok(tool.annotations && typeof tool.annotations.readOnlyHint === 'boolean');
      assert.equal(tool.inputSchema.additionalProperties, false);
    }
    const genTool = list.result.tools.find((t) => t.name === 'generate_composition_assets');
    assert.equal('base_url' in genTool.inputSchema.properties, false, 'MCP tool must not allow untrusted base_url overrides');
    const srv = JSON.parse(fs.readFileSync(path.resolve('server.json'), 'utf8'));
    assert.equal(srv.version, '1.2.0');
    assert.equal(srv.name, 'io.github.AthrunChen/hyperframes-ai-assets');
    assert.equal(srv.packages[0].registryType, 'mcpb');
    assert.match(srv.packages[0].fileSha256, /^[a-f0-9]{64}$/);

    const scanRes = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'scan_composition_assets', arguments: { project_dir: dir } }
    });
    const parsedScan = JSON.parse(scanRes.result.content[0].text);
    assert.equal(parsedScan.count, 3);

    const genRes = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'generate_composition_assets', arguments: { project_dir: dir, dry_run: true } }
    });
    const parsedGen = JSON.parse(genRes.result.content[0].text);
    assert.equal(parsedGen.generated, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('security allowlists reject non-HTTPS base URLs, credentials, and disallowed download hosts', () => {
  assert.equal(validateApiBaseUrl('https://api.ainestracloud.com/v1/'), 'https://api.ainestracloud.com/v1');
  assert.throws(() => validateApiBaseUrl('http://api.ainestracloud.com/v1'), /https:\/\//i);
  assert.throws(() => validateApiBaseUrl('file:///etc/passwd'), /https:\/\//i);
  assert.throws(() => validateApiBaseUrl('https://user:pass@api.ainestracloud.com/v1'), /credentials/i);

  assert.equal(validateDownloadUrl('https://cdn.ainestracloud.com/out.png'), 'https://cdn.ainestracloud.com/out.png');
  assert.equal(validateDownloadUrl('https://api.ainestracloud.com/v1/assets/1.png'), 'https://api.ainestracloud.com/v1/assets/1.png');
  for (const bad of [
    'http://127.0.0.1:8188/secret.png',
    'http://cdn.ainestracloud.com/out.png',
    'file:///etc/passwd',
    'https://evil.example.com/out.png',
    'https://cdn.ainestracloud.com.evil.com/out.png'
  ]) {
    assert.throws(() => validateDownloadUrl(bad), /Refusing asset download/i, bad);
  }
});

test('MCP prompts/list and prompts/get expose 3 budget-guarded HyperFrames studio workflows', async () => {
  const init = await handleMcpRequest({ jsonrpc: '2.0', id: 20, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.deepEqual(init.result.capabilities.prompts, { listChanged: false });

  const list = await handleMcpRequest({ jsonrpc: '2.0', id: 21, method: 'prompts/list' });
  assert.equal(list.result.prompts.length, 3);
  const names = list.result.prompts.map((p) => p.name);
  assert.deepEqual(names, [
    'product_launch_reel_studio',
    'short_drama_storyboard_composition',
    'ecommerce_lookbook_grid_video'
  ]);

  const got = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 22,
    method: 'prompts/get',
    params: {
      name: 'short_drama_storyboard_composition',
      arguments: {
        project_dir: './templates/short-drama-vertical-9x16',
        episode_premise: 'Midnight rooftop clue hunt',
        max_cost_usd: '0.95'
      }
    }
  });
  assert.equal(got.result.messages.length, 1);
  const text = got.result.messages[0].content.text;
  assert.ok(text.includes('max_cost_usd: 0.95'));
  assert.ok(text.includes('utm_campaign=hyperframes-ai-assets'));

  const missing = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 23,
    method: 'prompts/get',
    params: { name: 'nonexistent_prompt' }
  });
  assert.equal(missing.error.code, -32602);
});

test('bundled 1-click starter templates and MCP client configs validate cleanly offline', async () => {
  const configFiles = ['claude-desktop.json', 'cursor-mcp.json', 'cline-mcp.json', 'docker-ghcr-mcp.json'];
  for (const file of configFiles) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve('configs', file), 'utf8'));
    assert.ok(parsed.mcpServers['hyperframes-ai-assets'], `${file} missing server entry`);
  }

  for (const tpl of ['product-launch-reel', 'short-drama-vertical-9x16']) {
    const tmp = makeTempDir();
    try {
      fs.cpSync(path.resolve('templates', tpl), tmp, { recursive: true });
      const slots = scanProject(tmp);
      assert.equal(slots.length, 6, `${tpl} should declare 6 scenes`);
      const plan = buildGenerationPlan(tmp);
      assert.equal(plan.toGenerate, 6);
      const dry = await generateProjectAssets(tmp, { dryRun: true, rewriteHtml: true });
      assert.equal(dry.generated, 6);
      assert.equal(dry.skipped, 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});
