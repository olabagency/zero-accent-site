// Échanges avec le serveur. La note vient toujours d'Azure, via la fonction assess : jamais simulée.
// Contrat décrit dans README.md (« Ce que le serveur doit fournir »).
import { config } from './config.js';
import { SENTENCES } from './content.js';

/** Faux tant que le serveur n'est pas renseigné : le test annonce alors son ouverture prochaine. */
export const open = !!config.apiUrl;
const KEY = 'za_visit'; // seul élément stocké dans le navigateur

export class ApiError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // NETWORK | SERVER | QUOTA | BUSY | GONE | UNKNOWN
  }
}

const token = () => {
  try { return localStorage.getItem(KEY) ?? ''; } catch { return memory; }
};
let memory = '';
const save = (value) => {
  memory = value;
  try { value ? localStorage.setItem(KEY, value) : localStorage.removeItem(KEY); } catch { /* navigation privée */ }
};

export const hasConsent = () => !!token() && token() !== 'demo'; // « demo » : reste de l'ancienne version

async function request(name, body, form) {
  let res;
  try {
    res = await fetch(`${config.apiUrl}/functions/v1/${name}`, {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        ...(token() && { 'x-visit-token': token() }),
        ...(!form && { 'Content-Type': 'application/json' }),
      },
      body: form ?? JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError('NETWORK');
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  if (res.status === 401) save('');
  if (res.status === 404 || res.status === 410) throw new ApiError('GONE');
  if (res.status === 409) throw new ApiError('DUEL_LIMIT');
  if (res.status === 429) throw new ApiError(data?.error === 'busy' ? 'BUSY' : 'QUOTA');
  throw new ApiError(res.status >= 500 ? 'SERVER' : 'UNKNOWN');
}

export async function consent(source) {
  const data = await request('web', { action: 'visit', consent_at: new Date().toISOString(), source });
  save(data.token);
}

/** Mesure d'audience sans identifiant de visiteur ; un échec ne gêne jamais le test. */
export function event(name, source, extra) {
  if (!open) return;
  fetch(`${config.apiUrl}/functions/v1/web`, {
    method: 'POST',
    keepalive: true,
    headers: { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'event', name, source, ...extra }),
  }).catch(() => {});
}

export async function assess(index, recording, attemptId, duelCode) {
  const form = new FormData();
  form.append('audio', recording.wav, 'reading.wav');
  form.append('sentence_id', SENTENCES[index].id);
  form.append('client_attempt_id', attemptId);
  form.append('mode', 'web');
  if (duelCode) form.append('duel_code', duelCode);
  return request('assess', null, form);
}

export const createDuel = (attempt, name) => request('web', { action: 'duel_create', attempt_id: attempt.attempt_id, name });

export const readDuel = async ({ code }) => ({ code, ...(await request('web', { action: 'duel_get', code })) });

export async function erase() {
  if (token()) await request('web', { action: 'erase' });
  save('');
}
