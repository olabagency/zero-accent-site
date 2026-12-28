// Échanges avec le serveur. Sans config.apiUrl : mode démo, rien ne quitte le téléphone.
// Contrat décrit dans README.md (« Ce que le serveur doit fournir »).
import { config } from './config.js';
import { SENTENCES } from './content.js';

export const demo = !config.apiUrl;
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

// Un accord donné en démo ne vaut pas pour la vraie notation.
export const hasConsent = () => !!token() && (demo || token() !== 'demo');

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
  if (res.status === 429) throw new ApiError(data?.error === 'busy' ? 'BUSY' : 'QUOTA');
  throw new ApiError(res.status >= 500 ? 'SERVER' : 'UNKNOWN');
}

export async function consent(source) {
  if (demo) return save('demo');
  const data = await request('web', { action: 'visit', consent_at: new Date().toISOString(), source });
  save(data.token);
}

/** Mesure d'audience sans identifiant de visiteur ; un échec ne gêne jamais le test. */
export function event(name, source, extra) {
  if (demo) return;
  fetch(`${config.apiUrl}/functions/v1/web`, {
    method: 'POST',
    keepalive: true,
    headers: { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'event', name, source, ...extra }),
  }).catch(() => {});
}

const colorFor = (s) => (s >= 80 ? 'green' : s >= 60 ? 'orange' : 'red');

/** Note simulée : varie avec la durée lue, ne dit rien de l'accent réel. */
function simulate(index, recording) {
  const sentence = SENTENCES[index];
  const seed = Math.round(recording.ms / 70) + index * 13;
  const words = sentence.text.split(' ').map((text, i) => {
    const target = sentence.targets.find((x) => x[0] === i);
    const score = target ? 40 + ((seed + i * 17) % 55) : 84 + ((seed + i * 5) % 16);
    return { text, score, color: colorFor(score), ...(target && { target: { sound: target[3], span: [target[1], target[2]], score } }) };
  });
  const scored = words.filter((w) => w.target);
  const average = scored.reduce((n, w) => n + w.score, 0) / scored.length;
  return { status: 'ok', attempt_id: crypto.randomUUID(), accent_pct: Math.round(100 - average * 0.75), words };
}

export async function assess(index, recording, attemptId, duelCode) {
  if (demo) {
    await new Promise((r) => setTimeout(r, 600));
    if (recording.ms < 800) return { status: 'rejected', reason: 'TOO_SHORT' };
    if (recording.peak < 0.01) return { status: 'rejected', reason: 'NO_SPEECH' };
    if (recording.clipped > 0.02) return { status: 'rejected', reason: 'TOO_LOUD' };
    return simulate(index, recording);
  }
  const form = new FormData();
  form.append('audio', recording.wav, 'reading.wav');
  form.append('sentence_id', SENTENCES[index].id);
  form.append('client_attempt_id', attemptId);
  form.append('mode', 'web');
  if (duelCode) form.append('duel_code', duelCode);
  return request('assess', null, form);
}

export async function createDuel(attempt, name) {
  if (demo) {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = [...crypto.getRandomValues(new Uint8Array(8))].map((n) => alphabet[n % 32]).join('');
    return { code, score: attempt.accent_pct };
  }
  return request('web', { action: 'duel_create', attempt_id: attempt.attempt_id, name });
}

/** En démo le défi n'est enregistré nulle part : la note vient de l'adresse. */
export async function readDuel({ code, score }) {
  if (demo) return { code, score, name: '', draw_margin: config.demo.drawMargin, attempts_left: config.demo.duelAttempts };
  return { code, ...(await request('web', { action: 'duel_get', code })) };
}

export const feedback = (value) => (demo ? Promise.resolve() : request('web', { action: 'feedback', value }));

export async function erase() {
  if (!demo && token()) await request('web', { action: 'erase' });
  save('');
}
