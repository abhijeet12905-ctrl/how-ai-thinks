// Builds the single self-contained page: index.html (committed, served as-is).
// Usage: npm install && npm run build
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('.build', { recursive: true });
await build({
  entryPoints: ['src/main.jsx'], bundle: true, format: 'iife', target: 'es2020', outfile: '.build/app.js',
  jsx: 'transform', jsxFactory: 'React.createElement', jsxFragment: 'React.Fragment', charset: 'utf8', legalComments: 'none'
});
execFileSync('npx', ['tailwindcss', '-c', 'tailwind.config.cjs', '-i', 'src/input.css', '-o', '.build/app.css', '--minify'], { stdio: 'inherit' });
const js = readFileSync('.build/app.js', 'utf8').replace(/<\/script/gi, '<\\/script');
const css = readFileSync('.build/app.css', 'utf8');
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>How AI Thinks</title>
<meta name="description" content="Train a tiny AI in your browser and see how it learns, in seven hands-on chapters.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600;700&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="root">
  <noscript><p style="padding:24px;font-family:system-ui,sans-serif">How AI Thinks is an interactive page and needs JavaScript to run.</p></noscript>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
<script>${js}</script>
</body>
</html>
`;
writeFileSync('index.html', html);
console.log('Built index.html,', (html.length / 1024).toFixed(0) + ' KB');
