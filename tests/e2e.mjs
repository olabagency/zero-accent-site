// Parcours dans Chromium avec un faux micro : démo, puis serveur simulé (contrat du README).
//   NODE_PATH=$(npm root -g) node tests/e2e.mjs [dossier des captures]
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(import.meta.dirname, '..');
const shots = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  let path = new URL(req.url, 'http://x').pathname;
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, done));
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const errors = [];

async function open(path, { config } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], bypassCSP: !!config });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !config && errors.push(m.text()));
  if (config) await config(page);
  await page.goto(base + path);
  return page;
}
const click = (page, name) => page.getByRole('button', { name }).click();
const sees = (page, text) => page.getByText(text).first().waitFor();
const snap = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });

/** Maintient le micro 1,5 s. */
async function read(page) {
  const mic = page.locator('button.mic');
  await mic.hover();
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
}

// ---- Démo : test complet ----
let page = await open('/test/?s=tiktok-012');
await snap(page, '1-accueil');
await click(page, /Faire mon test/);
await snap(page, '2-accord');
await click(page, /J’accepte/);
for (let i = 0; i < 3; i++) {
  await sees(page, `phrase ${i + 1} sur 3`);
  if (i === 1) await snap(page, '3-lecture');
  await read(page);
  await click(page, i < 2 ? /Phrase suivante/ : /Voir mon résultat/);
}
await sees(page, 'Ton annonce de bord');
await page.waitForTimeout(1100);
await snap(page, '4-resultat');
assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['za_visit']);

const download = page.waitForEvent('download');
await click(page, 'Partager mon score');
const story = await (await download).path();
if (shots) await (await import('node:fs/promises')).copyFile(story, join(shots, '5-story.png'));

await click(page, /Défier un ami/);
await page.getByLabel(/Ton prénom/).fill('Léa <3');
await click(page, 'Envoyer le défi');
await sees(page, 'Lettres, espaces');
await page.getByLabel(/Ton prénom/).fill('Léa');
await click(page, 'Envoyer le défi');
const link = await page.getByRole('link', { name: 'Envoyer sur WhatsApp' }).getAttribute('href');
const duelUrl = new URL(decodeURIComponent(link.split('text=')[1]).match(/http\S+/)[0]);
assert.match(duelUrl.pathname, /^\/defi\/\d+\/$/);
assert.equal(duelUrl.searchParams.get('s'), 'tiktok-012');
await click(page, 'Fermer');
await click(page, 'Effacer mon test');
await sees(page, 'Ton test est effacé');
assert.equal(await page.evaluate(() => localStorage.length), 0);

// ---- Démo : lien reçu, verdict, puis test complet en 2 phrases ----
page = await open(duelUrl.pathname + duelUrl.search);
await sees(page, 'à battre');
await snap(page, '6-defi-recu');
await click(page, /Relever le défi/);
await click(page, /J’accepte/);
await read(page);
await sees(page, /Ta lecture/);
await snap(page, '7-verdict');
await click(page, 'Faire le test complet');
await sees(page, 'phrase 1 sur 3');
await read(page);
await click(page, /Phrase suivante/);
await read(page);
await click(page, /Voir mon résultat/);
await sees(page, 'Ton annonce de bord');

// ---- Serveur simulé ----
let mode = 'ok';
let nextScore = 68;
const calls = [];
const fake = async (tab) => {
  await tab.route('**/assets/config.js', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: "export const config = { apiUrl: 'https://api.test', anonKey: 'k', appStoreUrl: 'https://apps.apple.com/app/id1', domain: 'zeroaccent.app' };",
  }));
  await tab.route('https://api.test/**', async (route) => {
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const json = (status, body) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.url().endsWith('/assess')) {
      if (mode === 'rejected') return json(200, { status: 'rejected', reason: 'NOISY' });
      if (mode === 'quota') return json(429, { error: 'quota' });
      if (mode === 'busy') return json(429, { error: 'busy' });
      if (mode === 'down') return json(502, {});
      return json(200, { status: 'ok', attempt_id: 'a1', accent_pct: nextScore, words: [{ text: 'this', score: 50, color: 'red', target: { sound: 'TH_VOICED', span: [0, 2], score: 50 } }] });
    }
    const body = req.postDataJSON();
    calls.push(body.action === 'event' ? body.name : body.action);
    if (body.action === 'visit') return json(200, { token: 'tok' });
    if (body.action === 'duel_get') return mode === 'gone' ? json(404, {}) : json(200, { score: 61, name: 'Léa', draw_margin: 3, attempts_left: 3 });
    return json(200, {});
  });
};

mode = 'gone';
page = await open('/defi/61/?c=K7Q2M9TX', { config: fake });
await sees(page, 'Ce défi n’est plus disponible');

for (const [status, expected] of [['rejected', 'trop de bruit'], ['quota', 'limite d’essais'], ['busy', 'Beaucoup de monde'], ['down', 'ne répond pas']]) {
  mode = 'ok';
  page = await open('/defi/61/?c=K7Q2M9TX', { config: fake });
  await click(page, /Relever le défi/);
  await click(page, /J’accepte/);
  mode = status;
  await read(page);
  await sees(page, new RegExp(expected, 'i'));
}
mode = 'ok'; // « Réessayer » renvoie l'enregistrement gardé en mémoire
await click(page, 'Réessayer');
await sees(page, 'Léa garde la main');
await sees(page, 'Il te manque 7 points');
nextScore = 64;
await click(page, 'Réessayer');
await read(page);
await sees(page, 'On n’entend pas la différence');
page = await open('/defi/61/?c=K7Q2M9TX', { config: fake });
await click(page, /Relever le défi/);
await click(page, /J’accepte/);
nextScore = 48;
await read(page);
await sees(page, '13 points de moins que Léa');
await snap(page, '8-victoire');
for (const name of ['visit', 'duel_get', 'web_consent', 'web_mic_ready', 'web_duel_opened', 'web_duel_played']) assert.ok(calls.includes(name), name);

assert.deepEqual(errors, []);
await browser.close();
server.close();
console.log('Parcours OK');
