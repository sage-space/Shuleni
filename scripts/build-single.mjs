// Bundle the Vite build into one self-contained HTML body (for hosts that
// take a single page, e.g. a claude.ai Artifact). Run after `vite build`.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const assets = readdirSync('dist/assets');
const css = assets
  .filter((f) => f.endsWith('.css'))
  .map((f) => readFileSync(`dist/assets/${f}`, 'utf8'))
  .join('\n')
  // Inline fonts as data: URIs (the single page can't load sibling files).
  .replace(/url\(\.\/([^)]+\.woff2)\)/g, (_, name) => `url(data:font/woff2;base64,${readFileSync(`dist/assets/${name}`).toString('base64')})`);
const js = assets
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(`dist/assets/${f}`, 'utf8'))
  .join('\n')
  .replace(/<\/script/gi, '<\\/script');

const html = `<title>Shuleni school prototype</title>
<meta name="theme-color" content="#0f4a96">
<style>${css}</style>
<div id="root"></div>
<script type="module">${js}</script>
`;
writeFileSync('dist/shuleni.html', html);
console.log(`dist/shuleni.html ${(html.length / 1024).toFixed(0)} KB`);
