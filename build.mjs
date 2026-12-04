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
const URL = 'https://how-ai-thinks-abhijeet.vercel.app/';
const TITLE = 'How AI Thinks: Train a Tiny Neural Network in Your Browser';
const DESC = 'Train a tiny neural network in your browser and watch it learn to write. Seven hands-on chapters, built from scratch in plain JavaScript. By Abhijeet Prasad.';
// Structured data: tells search engines this is a free educational web app and who made it.
const jsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'How AI Thinks',
  alternateName: TITLE,
  url: URL,
  description: DESC,
  image: URL + 'og-image.png',
  inLanguage: 'en',
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'Any (runs in a web browser)',
  browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  educationalLevel: 'Beginner',
  learningResourceType: 'Interactive explainer',
  teaches: ['Neural networks', 'Next-token prediction', 'Word embeddings', 'Gradient descent', 'Backpropagation', 'Attention'],
  license: 'https://opensource.org/licenses/MIT',
  codeRepository: 'https://github.com/abhijeet12905-ctrl/how-ai-thinks',
  author: { '@type': 'Person', name: 'Abhijeet Prasad', url: 'https://github.com/abhijeet12905-ctrl', sameAs: ['https://github.com/abhijeet12905-ctrl'] },
  creator: { '@type': 'Person', name: 'Abhijeet Prasad', url: 'https://github.com/abhijeet12905-ctrl' }
}).replace(/</g, '\\u003c');

// Plain HTML that crawlers and no-JS visitors can read. React replaces it when the app starts.
const CHAPTERS = [
  ['Start', 'A small network trains while you read the intro, then continues a sentence you type.'],
  ['Guessing the next letter', 'Count which letter follows which, then generate text from the counts alone.'],
  ['Turning words into numbers', 'Drag words around a map and watch their nearest neighbours change.'],
  ['One neuron', 'Sort dots by hand with three dials, then let the neuron learn to do it.'],
  ['Learning from mistakes', 'Roll a ball downhill and see what the learning rate does.'],
  ['Train it yourself', 'Train a character-level network on built-in texts or your own.'],
  ['Attention', 'See how each word looks back at earlier words to decide what "it" means.'],
  ['From toy to Claude', 'Scale from this toy up to models with hundreds of billions of parameters.']
];
const summary = `<div class="ssr">
    <p class="ssr-k">About 10 minutes, hands on</p>
    <h1>How AI Thinks</h1>
    <p class="ssr-lead">Train a tiny neural network in your browser and watch it learn to write. No maths beyond adding and multiplying.</p>
    <p>When you type on a phone, it suggests the next word. An AI like Claude does a grown-up version of the same trick: it looks at what has been written so far and guesses what comes next. This page builds a small one in your browser so you can test that idea yourself, one chapter and one experiment at a time. Each chapter also has a "For engineers" panel with the real maths.</p>
    <h2>What is inside</h2>
    <ol start="0">
${CHAPTERS.map(([t, d]) => `      <li><b>${t}.</b> ${d}</li>`).join('\n')}
    </ol>
    <p>The neural network is written from scratch in plain JavaScript, with backpropagation and the Adam optimiser and no machine-learning library. Training runs in a Web Worker so the page stays smooth.</p>
    <p class="ssr-by">Designed &amp; directed by <a href="https://github.com/abhijeet12905-ctrl" rel="author">Abhijeet Prasad</a> · <a href="https://github.com/abhijeet12905-ctrl/how-ai-thinks">Source code on GitHub</a></p>
    <noscript><p class="ssr-note">The experiments on this page need JavaScript. Turn it on to train the network yourself.</p></noscript>
  </div>`;
const ssrCss = `.ssr{max-width:720px;margin:0 auto;padding:84px 20px 56px;font-family:var(--font-body);color:var(--ink);line-height:1.65}
.ssr h1{font-family:var(--font-display);font-size:2.6rem;font-weight:600;line-height:1.05;margin:.25rem 0 0}
.ssr h2{font-family:var(--font-display);font-size:1.5rem;font-weight:600;margin:2rem 0 .5rem}
.ssr-k{font-family:var(--font-mono);font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin:0}
.ssr-lead{font-size:1.25rem;margin:1rem 0}
.ssr ol{padding-left:1.4rem}.ssr li{margin:.35rem 0}
.ssr a{color:var(--ink);text-decoration:underline;text-underline-offset:2px}
.ssr-by,.ssr-note{font-size:.9rem;color:var(--muted)}`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TITLE}</title>
<meta name="description" content="${DESC}">
<link rel="canonical" href="${URL}">
<meta name="google-site-verification" content="XWKnflos1lTKzNfIBklWGC3nQALqvbcW8qiafWZV_bM">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="author" content="Abhijeet Prasad">
<meta name="theme-color" content="#F7F3EA">
<link rel="icon" href="favicon.ico" sizes="any">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="manifest" href="site.webmanifest">
<meta property="og:type" content="website">
<meta property="og:site_name" content="How AI Thinks">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${DESC}">
<meta property="og:url" content="${URL}">
<meta property="og:locale" content="en_IN">
<meta property="og:image" content="https://how-ai-thinks-abhijeet.vercel.app/og-image.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="How AI Thinks: train a tiny AI in your browser and watch it learn to write. By Abhijeet Prasad.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${TITLE}">
<meta name="twitter:description" content="${DESC}">
<meta name="twitter:image" content="https://how-ai-thinks-abhijeet.vercel.app/og-image.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600;700&display=swap" rel="stylesheet">
<style>${css}
${ssrCss}</style>
<script type="application/ld+json">${jsonLd}</script>
<!-- Vercel Web Analytics: cookieless visitor counts -->
<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>
<script defer src="/_vercel/insights/script.js"></script>
</head>
<body>
<div id="root">
  ${summary}
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
<script>${js}</script>
</body>
</html>
`;
writeFileSync('index.html', html);
console.log('Built index.html,', (html.length / 1024).toFixed(0) + ' KB');
