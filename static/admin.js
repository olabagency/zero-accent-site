// Page /admin : le mot de passe est vérifié par la fonction web ; il reste en mémoire, jamais stocké.
import { config } from './config.js';

const $ = (id) => document.getElementById(id);
const COLUMNS = { visits: 'Visites', started: 'Tests lancés', completed: 'Tests finis', duels: 'Défis créés', played: 'Défis joués', store: 'Clics App Store' };
const ERRORS = { 401: 'Mot de passe incorrect.', 429: 'Trop d’essais. Réessaie dans une heure.', 503: 'La page admin n’est pas encore activée (secret WEB_ADMIN_PASSWORD).' };
let password = '';

function table(element, first, key, rows, columns) {
  const row = (cells, tag) => {
    const tr = document.createElement('tr');
    tr.append(...cells.map((text) => Object.assign(document.createElement(tag), { textContent: text })));
    return tr;
  };
  element.replaceChildren(
    row([first, ...columns.map((c) => COLUMNS[c])], 'th'),
    ...rows.map((r) => row([r[key], ...columns.map((c) => r[c])], 'td')),
  );
}

async function load() {
  $('status').textContent = 'Chargement…';
  let res, data;
  try {
    res = await fetch(`${config.apiUrl}/functions/v1/web`, {
      method: 'POST',
      headers: { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'admin_stats', password, days: Number($('period').value) }),
    });
    data = await res.json();
  } catch {
    res = undefined;
  }
  if (!res?.ok || !data?.sources) {
    $('status').textContent = ERRORS[res?.status] ?? 'Le serveur ne répond pas.';
    return;
  }
  $('login').hidden = true;
  $('dashboard').hidden = false;
  $('status').textContent = data.sources.length ? '' : 'Aucune visite sur cette période.';
  table($('sources'), 'Provenance', 'source', data.sources, Object.keys(COLUMNS));
  table($('days'), 'Jour', 'day', data.days, ['visits', 'started', 'completed']);
}

$('login').addEventListener('submit', (e) => {
  e.preventDefault();
  password = $('password').value;
  load();
});
$('period').addEventListener('change', load);
