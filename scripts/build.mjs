// Régénère ce qui vient d'ailleurs : couleurs de l'app, pages de défi, images d'aperçu.
//   node scripts/build.mjs [--app ../zero-accent] [--images]
// --app      relit src/theme/tokens.ts (aucune couleur recopiée à la main)
// --images   redessine og/*.png avec Playwright
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config } from '../static/config.js';
import { ringName } from '../static/logic.js';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const write = (path, content) => {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), content);
};

if (args.includes('--app')) {
  const app = resolve(args[args.indexOf('--app') + 1]);
  const { colors, accents, pastel } = await import(pathToFileURL(join(app, 'src/theme/tokens.ts')));
  const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const vars = {
    ...colors,
    ...pastel,
    ...Object.fromEntries(Object.entries(accents).flatMap(([n, a]) => [[`${n}-light`, a.light], [`${n}-tint`, a.tint], ...(n === 'red' ? [['red', a.main]] : [])])),
  };
  write('static/tokens.css', `/* Généré par scripts/build.mjs depuis src/theme/tokens.ts de l'app. Ne pas modifier. */\n:root {\n${Object.entries(vars).map(([k, v]) => `  --${kebab(k)}: ${v};`).join('\n')}\n}\n`);
}

const site = `https://${config.domain}`;
const short = 'Une phrase, 10 secondes, sans compte.';

/** up : chemin relatif vers la racine du site. */
// intro : texte présent avant le JavaScript (moteurs de recherche), remplacé dès que la page démarre.
function page({ up, kind, title, image, path, description = short, index = false, intro }) {
  // Les 101 pages de note ne servent qu'aux aperçus de lien : hors des résultats de recherche.
  const robots = config.apiUrl && index
    ? `\n<link rel="canonical" href="${site}/${path}">`
    : '\n<meta name="robots" content="noindex, follow">';
  const api = config.apiUrl ? ` ${new URL(config.apiUrl).origin}` : '';
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'${api}; img-src 'self' blob:; style-src 'self'">
<title>${title} · Zéro Accent</title>
<meta name="description" content="${description}">${robots}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Zéro Accent">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${site}/${path}">
<meta property="og:image" content="${site}/${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F7F3FB">
<link rel="icon" href="${up}logo.svg" type="image/svg+xml">
<link rel="preload" href="${up}static/bricolage-800.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}static/tokens.css">
<link rel="stylesheet" href="${up}static/app.css">
<script type="module" src="${up}static/app.js"></script>
</head>
<body data-page="${kind}">
<main id="app">${intro ? `\n<h1>${intro[0]}</h1>\n<p class="lead">${intro[1]}</p>\n` : ''}<noscript><p>Active JavaScript pour faire le test.</p></noscript></main>
</body>
</html>
`;
}

write('test/index.html', page({ up: '../', kind: 'test', title: 'Faire le test d’accent anglais en ligne', image: 'og/defi.png', path: 'test/', index: true,
  description: 'Lis 3 phrases en anglais et obtiens ton pourcentage d’accent français, mot par mot. Gratuit, sans compte, 1 minute, directement dans ton navigateur.',
  intro: ['Combien d’accent français as-tu en anglais ?', 'Lis 3 phrases. En 1 minute, tu sais quels sons te trahissent.'] }));
write('defi/index.html', page({ up: '../', kind: 'defi', title: 'Duel d’accent anglais : défie un ami', image: 'og/defi.png', path: 'defi/', index: true,
  description: 'Qui a le moins d’accent français en anglais ? Lis une phrase, envoie ta note à un ami : le plus petit score gagne. Gratuit et sans compte.',
  intro: ['Et toi, combien d’accent ?', 'Une phrase, 10 secondes. Envoie ta note à un ami : le plus petit score gagne.'] }));
for (let n = 0; n <= 100; n++) {
  write(`defi/${n}/index.html`, page({ up: '../../', kind: 'defi', title: `${n} % d’accent à battre. Et toi ?`, image: `og/${n}.png`, path: `defi/${n}/` }));
}

if (args.includes('--images')) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const data = (path, type) => `data:${type};base64,${readFileSync(join(root, path)).toString('base64')}`;
  const tokens = readFileSync(join(root, 'static/tokens.css'), 'utf8');
  mkdirSync(join(root, 'og'), { recursive: true });
  const card = (n) => `<style>${tokens}
@font-face{font-family:B;src:url(${data('static/bricolage-800.woff2', 'font/woff2')})}
body{margin:0;width:1200px;height:630px;background:var(--bg);color:var(--text);font-family:B;font-weight:800;display:flex;align-items:center;justify-content:center;gap:70px}
.ring{width:390px;height:390px;box-sizing:border-box;border-radius:50%;border:30px solid var(--${n === null ? 'lilac' : ringName(n)});background:var(--surface);display:flex;flex-direction:column;align-items:center;justify-content:center}
b{font-size:130px;line-height:1}b small{font-size:70px}
.ring span{font-size:34px;color:var(--text-muted)}
.brand{display:flex;align-items:center;gap:18px;font-size:34px}.brand img{width:60px}
h1{font-size:88px;line-height:.98;margin:30px 0 24px;width:540px}
p{font:400 32px sans-serif;margin:0;color:var(--text-muted)}</style>
<div class="ring"><b>${n === null ? '?' : n}<small>%</small></b><span>d’accent</span></div>
<div><div class="brand"><img src="${data('logo.svg', 'image/svg+xml')}">Zéro Accent</div><h1>Et toi, combien d’accent ?</h1><p>Une phrase, 10 secondes, sans compte</p></div>`;
  for (const n of [null, ...Array(101).keys()]) {
    await tab.setContent(card(n));
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: join(root, `og/${n ?? 'defi'}.png`) });
  }
  await browser.close();
}
