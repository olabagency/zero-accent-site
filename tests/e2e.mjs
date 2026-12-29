// Parcours dans Chromium avec un faux micro et un faux serveur (contrat du README).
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
  // Aucun essai ne touche le vrai serveur.
  await page.route('https://*.supabase.co/**', (route) => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, json: {} }));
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

// ---- Fermé tant que le serveur n'est pas renseigné : aucune note inventée ----
const closed = async (tab) => tab.route('**/static/config.js', (route) => route.fulfill({
  contentType: 'text/javascript', body: "export const config = { apiUrl: '', anonKey: '', appStoreUrl: '', domain: 'zeroaccent.app' };",
}));
let page = await open('/test/', { config: closed });
await sees(page, 'Le test ouvre très bientôt');

// ---- Référencement ----
const sitemap = await readFile(join(root, 'sitemap.xml'), 'utf8');
for (const [, path] of sitemap.matchAll(/<loc>https:\/\/zeroaccent\.app(\/[^<]*)<\/loc>/g)) {
  const html = await readFile(join(root, path, 'index.html'), 'utf8');
  assert.ok(html.includes(`rel="canonical" href="https://zeroaccent.app${path}"`), `canonical ${path}`);
  assert.ok(!html.includes('noindex'), `indexable ${path}`);
  assert.match(html, /<meta name="description"/);
}
assert.match(await readFile(join(root, 'defi/61/index.html'), 'utf8'), /noindex, follow/);
JSON.parse((await readFile(join(root, 'index.html'), 'utf8')).match(/ld\+json">(.*?)<\/script>/s)[1]);

// ---- Accueil : jeu d'écoute et sons ----
page = await open('/');
await snap(page, '0-accueil-site');
for (let i = 0; i < 3; i++) {
  await click(page, /Écouter le mot/);
  await page.locator('#game-choices button').first().click();
  await click(page, i < 2 ? /Mot suivant/ : /Voir mon score/);
}
await sees(page, 'sur 3');
await page.getByRole('tab', { name: /h soufflé/ }).click();
await sees(page, 'Ne le prononce pas');
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'débordement horizontal');
if (shots) await page.screenshot({ path: join(shots, '0-accueil-entier.png'), fullPage: true });

// ---- Serveur simulé ----
let mode = 'ok';
let nextScore = 68;
const calls = [];
const fake = async (tab) => {
  await tab.route('**/static/config.js', (route) => route.fulfill({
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
    if (body.action === 'duel_create') return json(200, { code: 'K7Q2M9TX', score: nextScore });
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
nextScore = 48;
await read(page);
await sees(page, '13 points de moins que Léa');
await snap(page, '8-victoire');
for (const name of ['visit', 'duel_get', 'web_consent', 'web_mic_ready', 'web_duel_opened', 'web_duel_played']) assert.ok(calls.includes(name), name);

// ---- Provenance et page admin ----
const sent = [];
page = await open('/?utm_source=TikTok', { config: async (tab) => {
  await tab.route('https://*.supabase.co/**', async (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    const stats = { sources: [{ source: 'tiktok', visits: 12, started: 7, completed: 5, duels: 2, played: 1, store: 0 }], days: [{ day: '2026-12-28', visits: 12, started: 7, completed: 5 }] };
    const refused = body.action === 'admin_stats' && body.password !== 'le bon mot de passe';
    await route.fulfill({ status: refused ? 401 : 200, headers: { 'Access-Control-Allow-Origin': '*' }, json: refused ? {} : stats });
  });
} });
await page.waitForTimeout(500);
assert.ok(sent.some((b) => b.name === 'web_visit' && b.source === 'tiktok'), 'visite comptée');
assert.match(await page.locator('header a.btn').getAttribute('href'), /test\/\?utm_source=tiktok$/);
await page.goto(`${base}/admin/`);
await page.getByLabel('Mot de passe').fill('faux');
await click(page, 'Entrer');
await sees(page, 'Mot de passe incorrect');
await page.getByLabel('Mot de passe').fill('le bon mot de passe');
await click(page, 'Entrer');
await sees(page, 'Par provenance');
await sees(page, 'tiktok');
await snap(page, '9-admin');


// ---- Test complet, défi, effacement ----
nextScore = 68;
mode = 'ok';
page = await open('/test/?s=tiktok-012', { config: fake });
await snap(page, '1-test');
await click(page, /Faire mon test/);
for (let i = 0; i < 3; i++) {
  await sees(page, `phrase ${i + 1} sur 3`);
  await read(page);
  await click(page, i < 2 ? /Phrase suivante/ : /Voir mon résultat/);
}
await sees(page, 'Ton annonce de bord');
assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['za_visit']);
const download = page.waitForEvent('download');
await click(page, 'Partager mon score');
await (await download).path();
await click(page, /Défier un ami/);
await page.getByLabel(/Ton prénom/).fill('Léa <3');
await click(page, 'Envoyer le défi');
await sees(page, 'Lettres, espaces');
await page.getByLabel(/Ton prénom/).fill('Léa');
await click(page, 'Envoyer le défi');
const link = await page.getByRole('link', { name: 'Envoyer sur WhatsApp' }).getAttribute('href');
const duelUrl = new URL(decodeURIComponent(link.split('text=')[1]).match(/http\S+/)[0]);
assert.equal(duelUrl.pathname, '/defi/68/');
assert.equal(duelUrl.searchParams.get('utm_source'), 'defi');
await click(page, 'Fermer');
await click(page, 'Effacer mon test');
await sees(page, 'Ton test est effacé');
assert.equal(await page.evaluate(() => localStorage.length), 0);

assert.deepEqual(errors, []);
await browser.close();
server.close();
console.log('Parcours OK');
