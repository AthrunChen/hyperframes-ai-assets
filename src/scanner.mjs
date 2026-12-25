import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const ASPECT_TO_SIZE = {
  '16:9': '1536x1024',
  'landscape': '1536x1024',
  '9:16': '1024x1536',
  'portrait': '1024x1536',
  '1:1': '1024x1024',
  'square': '1024x1024'
};

export function resolveImageSize(sizeOrAspect = '16:9') {
  const key = String(sizeOrAspect || '16:9').trim().toLowerCase();
  if (/^\d{3,4}x\d{3,4}$/.test(key)) return key;
  return ASPECT_TO_SIZE[key] || '1536x1024';
}

/**
 * Safely resolve an output relative path inside rootDir, rejecting path traversal.
 */
export function resolveSafeAssetPath(rootDir, relPath) {
  const cleanRel = String(relPath || '').trim().replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('\0')) {
    throw new Error(`Invalid asset output path: "${relPath}"`);
  }
  const absRoot = path.resolve(rootDir);
  const absTarget = path.resolve(absRoot, cleanRel);
  const relativeCheck = path.relative(absRoot, absTarget);
  if (!relativeCheck || relativeCheck.startsWith('..') || path.isAbsolute(relativeCheck)) {
    throw new Error(`Refusing asset path outside project root: "${relPath}"`);
  }
  return { absPath: absTarget, relPath: relativeCheck.split(path.sep).join('/') };
}

function parseAttributes(attrString) {
  const attrs = {};
  const attrRegex = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = attrRegex.exec(attrString)) !== null) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? '';
  }
  return attrs;
}

/**
 * Compute deterministic content hash for lockfile caching.
 */
export function computeAssetHash({ prompt, stylePrefix = '', model = 'gpt-image-2.6-sunburst', size = '1536x1024', quality = 'medium' }) {
  const payload = JSON.stringify({
    prompt: String(prompt || '').trim(),
    stylePrefix: String(stylePrefix || '').trim(),
    model: String(model || 'gpt-image-2.6-sunburst').trim(),
    size: resolveImageSize(size),
    quality: String(quality || 'medium').trim()
  });
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

/**
 * Scan an HTML composition file for declarative data-ai-prompt and data-ai-bg-prompt slots.
 */
export function scanHtmlFile(htmlPath, rootDir = path.dirname(htmlPath), defaults = {}) {
  const content = fs.readFileSync(htmlPath, 'utf8');
  const slots = [];
  const tagRegex = /<([a-zA-Z0-9-]+)\b([^>]*?\bdata-ai-(?:bg-)?prompt\s*=\s*(?:"[^"]*"|'[^']*')[^>]*?)\/?>/gi;
  let idx = 0;
  let match;

  while ((match = tagRegex.exec(content)) !== null) {
    idx += 1;
    const tag = match[1].toLowerCase();
    const attrs = parseAttributes(match[2]);
    const isBg = Boolean(attrs['data-ai-bg-prompt']);
    const prompt = (isBg ? attrs['data-ai-bg-prompt'] : attrs['data-ai-prompt'] || '').trim();
    if (!prompt) continue;

    const rawOut = attrs['data-ai-out'] || attrs.src || `assets/ai-slot-${idx}.png`;
    const safe = resolveSafeAssetPath(rootDir, rawOut);
    const model = attrs['data-ai-model'] || defaults.model || 'gpt-image-2.6-sunburst';
    const size = resolveImageSize(attrs['data-ai-size'] || attrs['data-ai-aspect'] || defaults.size || '16:9');
    const quality = attrs['data-ai-quality'] || defaults.quality || 'medium';
    const stylePrefix = attrs['data-ai-style'] || defaults.stylePrefix || '';
    const id = attrs.id || attrs['data-ai-id'] || path.basename(safe.relPath, path.extname(safe.relPath));

    slots.push({
      id,
      source: path.relative(rootDir, htmlPath).split(path.sep).join('/'),
      kind: isBg ? 'background' : tag === 'img' ? 'img' : 'element',
      prompt,
      stylePrefix,
      fullPrompt: stylePrefix ? `${stylePrefix}. ${prompt}` : prompt,
      model,
      size,
      quality,
      outputRelPath: safe.relPath,
      outputAbsPath: safe.absPath,
      hash: computeAssetHash({ prompt, stylePrefix, model, size, quality })
    });
  }

  return slots;
}

/**
 * Scan an assets.manifest.json file defining scene visual slots with shared style locks.
 */
export function scanManifestFile(manifestPath, rootDir = path.dirname(manifestPath)) {
  const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const stylePrefix = String(data.stylePrefix || data.style_prefix || '').trim();
  const defaultModel = String(data.model || 'gpt-image-2.6-sunburst').trim();
  const defaultSize = resolveImageSize(data.aspect || data.size || '16:9');
  const defaultQuality = String(data.quality || 'medium').trim();
  const items = Array.isArray(data.assets) ? data.assets : Array.isArray(data.scenes) ? data.scenes : [];

  return items
    .filter((item) => item && typeof item.prompt === 'string' && item.prompt.trim().length > 0)
    .map((item, idx) => {
      const id = String(item.id || `scene-${idx + 1}`).trim();
      const rawOut = item.out || item.output || `assets/${id}.png`;
      const safe = resolveSafeAssetPath(rootDir, rawOut);
      const model = String(item.model || defaultModel).trim();
      const size = resolveImageSize(item.size || item.aspect || defaultSize);
      const quality = String(item.quality || defaultQuality).trim();
      const itemStyle = item.stylePrefix !== undefined ? String(item.stylePrefix).trim() : stylePrefix;
      const prompt = item.prompt.trim();

      return {
        id,
        source: path.relative(rootDir, manifestPath).split(path.sep).join('/'),
        kind: item.kind || 'manifest',
        prompt,
        stylePrefix: itemStyle,
        fullPrompt: itemStyle ? `${itemStyle}. ${prompt}` : prompt,
        model,
        size,
        quality,
        outputRelPath: safe.relPath,
        outputAbsPath: safe.absPath,
        hash: computeAssetHash({ prompt, stylePrefix: itemStyle, model, size, quality })
      };
    });
}

/**
 * Scan a HyperFrames / Remotion project directory for both manifest and HTML asset declarations.
 */
export function scanProject(projectDir, defaults = {}) {
  const absRoot = path.resolve(projectDir);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Project directory does not exist: ${absRoot}`);
  }

  const seenByOutput = new Map();
  const manifestPath = path.join(absRoot, 'assets.manifest.json');
  if (fs.existsSync(manifestPath)) {
    for (const slot of scanManifestFile(manifestPath, absRoot)) {
      seenByOutput.set(slot.outputRelPath, slot);
    }
  }

  const entries = fs.readdirSync(absRoot, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
      const htmlPath = path.join(absRoot, entry.name);
      for (const slot of scanHtmlFile(htmlPath, absRoot, defaults)) {
        if (!seenByOutput.has(slot.outputRelPath)) {
          seenByOutput.set(slot.outputRelPath, slot);
        }
      }
    }
  }

  return Array.from(seenByOutput.values());
}
