import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { scanProject } from './scanner.mjs';

export const LOCKFILE_NAME = '.hyperframes-assets.lock.json';
export const DEFAULT_BASE_URL = 'https://api.ainestracloud.com/v1';
export const OFFICIAL_ASSET_HOSTS = new Set(['api.ainestracloud.com', 'cdn.ainestracloud.com']);

function isLoopbackHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  return h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]';
}

export function validateApiBaseUrl(rawUrl, { allowLoopbackHttp = false } = {}) {
  const clean = String(rawUrl || DEFAULT_BASE_URL).trim();
  if (!clean || /\s/.test(clean)) {
    throw new Error('Invalid base URL: must be a non-empty https:// URL without whitespace.');
  }
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error(`Invalid base URL: malformed URL '${clean}'.`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('Invalid base URL: embedded URL credentials are not permitted.');
  }
  const loopbackOk = allowLoopbackHttp && parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname);
  if (parsed.protocol !== 'https:' && !loopbackOk) {
    throw new Error(`Invalid base URL: only https:// is permitted (got '${parsed.protocol}').`);
  }
  return clean.replace(/\/+$/, '');
}

export function buildAllowedDownloadHosts(validatedBaseUrl) {
  const hosts = new Set(OFFICIAL_ASSET_HOSTS);
  try {
    const parsed = new URL(validatedBaseUrl);
    if (parsed.hostname) hosts.add(parsed.hostname.toLowerCase());
  } catch {
    // ignore
  }
  const extra = String(process.env.AINESTRA_ALLOWED_ASSET_HOSTS || '').trim();
  if (extra) {
    for (const part of extra.split(',')) {
      const h = part.trim().replace(/\.+$/, '').toLowerCase();
      if (h && !/[/:@\s]/.test(h)) hosts.add(h);
    }
  }
  return hosts;
}

export function validateDownloadUrl(rawUrl, { allowedHosts = OFFICIAL_ASSET_HOSTS, allowLoopbackHttp = false } = {}) {
  const clean = String(rawUrl || '').trim();
  if (!clean || /\s/.test(clean)) {
    throw new Error('Refusing asset download: empty or whitespace URL.');
  }
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error('Refusing asset download: malformed URL.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Refusing asset download: embedded URL credentials are not permitted.');
  }
  const host = parsed.hostname.replace(/\.+$/, '').toLowerCase();
  const loopbackOk = allowLoopbackHttp && parsed.protocol === 'http:' && isLoopbackHost(host);
  if (parsed.protocol !== 'https:' && !loopbackOk) {
    throw new Error(`Refusing asset download: only https:// is permitted (got '${parsed.protocol}').`);
  }
  if (!allowedHosts.has(host)) {
    throw new Error(`Refusing asset download from disallowed host '${host}'.`);
  }
  return parsed.toString();
}

export function readLockfile(projectDir) {
  const lockPath = path.join(path.resolve(projectDir), LOCKFILE_NAME);
  if (!fs.existsSync(lockPath)) {
    return { version: 1, entries: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    return { version: 1, entries: parsed.entries || {} };
  } catch {
    return { version: 1, entries: {} };
  }
}

export function writeLockfile(projectDir, lockData) {
  const lockPath = path.join(path.resolve(projectDir), LOCKFILE_NAME);
  fs.writeFileSync(lockPath, JSON.stringify(lockData, null, 2) + '\n', 'utf8');
}

/**
 * Compare scanned slots against the lockfile and existing files on disk.
 */
export function buildGenerationPlan(projectDir, options = {}) {
  const slots = scanProject(projectDir, options.defaults);
  const lock = readLockfile(projectDir);
  const force = Boolean(options.force);

  const items = slots.map((slot) => {
    const lockEntry = lock.entries[slot.outputRelPath];
    const fileExists = fs.existsSync(slot.outputAbsPath);
    let action = 'generate';
    let reason = 'new_asset';

    if (force) {
      action = 'generate';
      reason = 'forced';
    } else if (lockEntry && lockEntry.hash === slot.hash && fileExists) {
      action = 'skip';
      reason = 'cached_in_lockfile';
    } else if (lockEntry && lockEntry.hash !== slot.hash) {
      action = 'generate';
      reason = 'prompt_or_params_changed';
    } else if (lockEntry && !fileExists) {
      action = 'generate';
      reason = 'missing_on_disk';
    }

    return { ...slot, action, reason };
  });

  const toGenerate = items.filter((i) => i.action === 'generate').length;
  const toSkip = items.filter((i) => i.action === 'skip').length;

  return {
    projectDir: path.resolve(projectDir),
    totalSlots: items.length,
    toGenerate,
    toSkip,
    items
  };
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderDryRunSvg(slot) {
  const [w, h] = slot.size.split('x').map((n) => Number(n) || 1024);
  const title = escapeXml(slot.id);
  const promptPreview = escapeXml(slot.fullPrompt.slice(0, 96) + (slot.fullPrompt.length > 96 ? '...' : ''));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <rect x="48" y="48" width="${w - 96}" height="${h - 96}" rx="24" fill="none" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="14 10"/>
  <text x="50%" y="44%" text-anchor="middle" fill="#38bdf8" font-family="ui-sans-serif, system-ui, sans-serif" font-size="44" font-weight="700">${title}</text>
  <text x="50%" y="52%" text-anchor="middle" fill="#e2e8f0" font-family="ui-sans-serif, system-ui, sans-serif" font-size="24">${promptPreview}</text>
  <text x="50%" y="60%" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="20">DRY-RUN PLACEHOLDER · ${escapeXml(slot.model)} · ${escapeXml(slot.size)}</text>
</svg>
`;
}

/**
 * Call an OpenAI-compatible POST /images/generations endpoint and return image bytes.
 */
async function callImagesEndpoint({
  baseUrl,
  apiKey,
  model,
  prompt,
  size,
  quality,
  maxCostUsd,
  allowLoopbackHttp = false,
  fetchImpl = globalThis.fetch
}) {
  const normalizedBase = validateApiBaseUrl(baseUrl, { allowLoopbackHttp });
  const endpoint = `${normalizedBase}/images/generations`;
  const headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${apiKey}`,
    'idempotency-key': `hf-img-${crypto.randomUUID().slice(0, 12)}`
  };
  if (maxCostUsd !== undefined && maxCostUsd !== null) {
    const n = Number(maxCostUsd);
    if (!Number.isFinite(n) || n <= 0) {
      throw new Error('Invalid max_cost_usd: must be a positive number.');
    }
    headers['x-max-cost'] = String(n);
  }

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers,
    redirect: 'error',
    body: JSON.stringify({
      model,
      prompt,
      size,
      quality,
      n: 1
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Images API returned HTTP ${response.status}: ${errText.slice(0, 240)}`);
  }

  const json = await response.json();
  const first = Array.isArray(json.data) ? json.data[0] : null;
  if (!first) {
    throw new Error('Images API response did not include a data[0] asset');
  }

  if (typeof first.b64_json === 'string' && first.b64_json.length > 0) {
    return Buffer.from(first.b64_json, 'base64');
  }

  if (typeof first.url === 'string' && first.url.trim()) {
    const allowedHosts = buildAllowedDownloadHosts(normalizedBase);
    const safeDownloadUrl = validateDownloadUrl(first.url, { allowedHosts, allowLoopbackHttp });
    const download = await fetchImpl(safeDownloadUrl, { redirect: 'error' });
    if (!download.ok) {
      throw new Error(`Failed to download generated asset URL (HTTP ${download.status})`);
    }
    const arrBuf = await download.arrayBuffer();
    return Buffer.from(arrBuf);
  }

  throw new Error('Images API response lacked both b64_json and url fields');
}

/**
 * Generate all planned visual assets, update the lockfile, and optionally rewrite HTML references.
 */
export async function generateProjectAssets(projectDir, options = {}) {
  const plan = buildGenerationPlan(projectDir, options);
  const dryRun = Boolean(options.dryRun);
  const baseUrl = options.baseUrl || process.env.AINESTRA_BASE_URL || process.env.OPENAI_BASE_URL || DEFAULT_BASE_URL;
  const apiKey = options.apiKey || process.env.AINESTRA_API_KEY || process.env.OPENAI_API_KEY || '';
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const allowLoopbackHttp = Boolean(options.allowLoopbackHttp);

  if (!dryRun && plan.toGenerate > 0 && !apiKey) {
    throw new Error('Missing API key: set AINESTRA_API_KEY (get one at https://ainestracloud.com/?utm_source=github&utm_medium=oss&utm_campaign=hyperframes-ai-assets) or OPENAI_API_KEY, or pass --dry-run for offline preview.');
  }

  const lock = readLockfile(projectDir);
  const results = [];

  for (const item of plan.items) {
    if (item.action === 'skip') {
      results.push({ id: item.id, outputRelPath: item.outputRelPath, status: 'skipped', reason: item.reason });
      continue;
    }

    fs.mkdirSync(path.dirname(item.outputAbsPath), { recursive: true });

    let writtenPath = item.outputAbsPath;
    let writtenRelPath = item.outputRelPath;

    if (dryRun) {
      if (!writtenPath.toLowerCase().endsWith('.svg')) {
        writtenPath = writtenPath.replace(/\.[^.]+$/, '.svg');
        writtenRelPath = writtenRelPath.replace(/\.[^.]+$/, '.svg');
      }
      fs.writeFileSync(writtenPath, renderDryRunSvg(item), 'utf8');
      results.push({
        id: item.id,
        outputRelPath: writtenRelPath,
        status: 'dry_run',
        bytes: Buffer.byteLength(renderDryRunSvg(item), 'utf8')
      });
    } else {
      const bytes = await callImagesEndpoint({
        baseUrl,
        apiKey,
        model: item.model,
        prompt: item.fullPrompt,
        size: item.size,
        quality: item.quality,
        maxCostUsd: options.maxCostUsd,
        allowLoopbackHttp,
        fetchImpl
      });
      fs.writeFileSync(writtenPath, bytes);
      lock.entries[item.outputRelPath] = {
        id: item.id,
        hash: item.hash,
        model: item.model,
        size: item.size,
        updatedAt: new Date().toISOString()
      };
      results.push({
        id: item.id,
        outputRelPath: writtenRelPath,
        status: 'generated',
        bytes: bytes.length
      });
    }
  }

  if (!dryRun) {
    writeLockfile(projectDir, lock);
  }

  if (options.rewriteHtml) {
    rewriteHtmlAssetLinks(projectDir, results);
  }

  return {
    projectDir: plan.projectDir,
    dryRun,
    generated: results.filter((r) => r.status === 'generated' || r.status === 'dry_run').length,
    skipped: results.filter((r) => r.status === 'skipped').length,
    results
  };
}

/**
 * Update HTML elements whose data-ai-out matched a generated dry-run SVG or live PNG path.
 */
export function rewriteHtmlAssetLinks(projectDir, results) {
  const absRoot = path.resolve(projectDir);
  const byId = new Map(results.map((r) => [r.id, r.outputRelPath]));
  const entries = fs.readdirSync(absRoot, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.html')) continue;
    const htmlPath = path.join(absRoot, entry.name);
    let html = fs.readFileSync(htmlPath, 'utf8');
    let changed = false;

    html = html.replace(/<img\b([^>]*\bdata-ai-prompt\s*=[^>]*)\/?>/gi, (fullMatch) => {
      const idMatch = fullMatch.match(/\b(?:id|data-ai-id)\s*=\s*["']([^"']+)["']/i);
      if (!idMatch) return fullMatch;
      const newRel = byId.get(idMatch[1]);
      if (!newRel) return fullMatch;
      if (/\bsrc\s*=\s*["'][^"']*["']/i.test(fullMatch)) {
        const updated = fullMatch.replace(/\bsrc\s*=\s*["'][^"']*["']/i, `src="${newRel}"`);
        if (updated !== fullMatch) changed = true;
        return updated;
      }
      changed = true;
      return fullMatch.replace(/^<img\b/i, `<img src="${newRel}"`);
    });

    if (changed) {
      fs.writeFileSync(htmlPath, html, 'utf8');
    }
  }
}
