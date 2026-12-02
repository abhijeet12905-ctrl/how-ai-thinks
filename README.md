# How AI Thinks

**Train a tiny AI in your browser and watch it learn, in seven hands-on chapters.**

How AI Thinks takes someone with no maths beyond adding and multiplying from "what is guessing the next letter?" to "I just trained a neural network myself", in about ten minutes of scrolling and playing. Every chapter also has a "For engineers" panel with the real maths.

**Try it live:** https://how-ai-thinks-abhijeet.vercel.app
(also on GitHub Pages: https://abhijeet12905-ctrl.github.io/how-ai-thinks/)

![How AI Thinks: a tiny network trained in the browser for 24 seconds continues the sentence "the fox", with its top guesses for the next letter shown as bars](screenshot.png)

## What's inside

| | Chapter | What you do |
|---|---|---|
| 0 | Start | A small network trains while you read the intro, then continues a sentence you type |
| 1 | Guessing the next letter | Count which letter follows which, then generate text from the counts alone |
| 2 | Turning words into numbers | Drag words around a map and watch their nearest neighbours change |
| 3 | One neuron | Sort dots by hand with three dials, then let the neuron learn to do it |
| 4 | Learning from mistakes | Roll a ball downhill and see what the learning rate does |
| 5 | Train it yourself | Train a character-level network on built-in texts or your own |
| 6 | Attention | See how each word looks back at earlier words to decide what "it" means |
| 7 | From toy to Claude | Scale from this toy up to models with hundreds of billions of parameters |

## How it works

- **The network is written from scratch** in plain JavaScript on `Float64Array`: embedding → tanh hidden layer → softmax, with forward pass, backpropagation and the Adam optimiser. No machine-learning library.
- **It proves its own maths.** The "Under the hood" panel runs a gradient check on the live network, comparing backprop against finite differences. It also shows the parameter count and training speed, and has a NaN/Infinity guard you can trip on purpose.
- **Training runs in a Web Worker**, so the page stays smooth while it learns.
- **Every simplification is labelled** on the page, with a short note on what was left out.
- **The three training texts were written for this page**, so nothing is quoted from existing books, poems or songs.

## Run it

It's a single self-contained page. To view it, open `index.html` in a browser. React and the fonts load from public CDNs.

To change the source and rebuild:

```bash
npm install
npm run build   # writes index.html
npm test        # gradient checks + loss falls on every built-in text
```

## Project layout

```
index.html          the built page (this is what gets deployed)
favicon.*, icon-*.png, apple-touch-icon.png, site.webmanifest   app icons
og-image.png        the link-preview card for WhatsApp, LinkedIn, X and Slack
screenshot.png      the picture at the top of this README
robots.txt, sitemap.xml   tell search engines and AI crawlers what to read
vercel.json         Vercel settings: serve the prebuilt page, plus security headers
src/engine.js       the neural network: forward pass, backprop, Adam, gradient check
src/data.js         training texts and the data behind each chapter
src/ch0.jsx … ch7.jsx   one file per chapter
src/ui.jsx          shared components
src/main.jsx        page shell: top bar, footer, scroll progress
src/input.css       styles (Tailwind)
build.mjs           bundles everything into index.html
test/               engine tests (no browser needed)
```

## Deploy

`index.html` is prebuilt and committed, so any static host can serve the repo as-is.

- **GitHub Pages:** Settings → Pages → Deploy from a branch → `main` / root.
- **Vercel:** import the repo. `vercel.json` tells Vercel to serve the committed page with no install or build step. Every push to `main` redeploys it.

## Credits

Designed & directed by **[Abhijeet Prasad](https://github.com/abhijeet12905-ctrl)**.

## License

[MIT](LICENSE)
