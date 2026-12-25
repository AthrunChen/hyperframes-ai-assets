import fs from 'node:fs';
import path from 'node:path';

/**
 * Create a starter 3-scene HyperFrames-compatible HTML composition and assets manifest.
 */
export function scaffoldComposition(targetDir) {
  const absDir = path.resolve(targetDir);
  fs.mkdirSync(path.join(absDir, 'assets'), { recursive: true });

  const manifest = {
    stylePrefix: 'Clean editorial motion-graphics frame, subtle studio lighting, ultra-crisp typography-safe negative space',
    model: 'gpt-image-2.6-sunburst',
    aspect: '16:9',
    quality: 'medium',
    assets: [
      {
        id: 'scene-intro-hero',
        out: 'assets/scene-intro-hero.png',
        prompt: 'Futuristic glowing glass prism refracting light beams over a deep obsidian slate canvas'
      },
      {
        id: 'scene-architecture-card',
        out: 'assets/scene-architecture-card.png',
        prompt: 'Minimal isometric cloud API gateway connecting multiple neural nodes in electric cyan and amber'
      },
      {
        id: 'scene-outro-backdrop',
        out: 'assets/scene-outro-backdrop.png',
        prompt: 'Minimal dark gradient horizon with subtle aurora mesh for product launch closing title card'
      }
    ]
  };

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>HyperFrames AI Assets Demo Composition</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { width: 1920px; height: 1080px; background: #090d16; color: #f8fafc; font-family: system-ui, sans-serif; overflow: hidden; }
    .scene { position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
    .scene img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.72; }
    .caption { position: relative; z-index: 2; text-align: center; padding: 32px 56px; border-radius: 20px; background: rgba(9, 13, 22, 0.65); backdrop-filter: blur(12px); }
    h1 { font-size: 72px; letter-spacing: -0.02em; }
    p { font-size: 28px; color: #cbd5e1; margin-top: 12px; }
  </style>
</head>
<body>
  <section class="scene" data-scene="intro" data-duration="4s">
    <img id="scene-intro-hero" src="assets/scene-intro-hero.png" data-ai-prompt="Futuristic glowing glass prism refracting light beams over a deep obsidian slate canvas" data-ai-aspect="16:9" alt="Intro hero" />
    <div class="caption">
      <h1>Ship AI Videos from HTML</h1>
      <p>Declarative visual assets generated via OpenAI-compatible Images APIs</p>
    </div>
  </section>
</body>
</html>
`;

  const manifestPath = path.join(absDir, 'assets.manifest.json');
  const htmlPath = path.join(absDir, 'index.html');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.writeFileSync(htmlPath, html, 'utf8');

  return { targetDir: absDir, files: [manifestPath, htmlPath] };
}
