// Calculs purs (testés par tests/logic.test.mjs) : pas de DOM, pas de réseau.

/** Anneau de note, comme la carte de partage de l'app. */
export const ringName = (pct) => (pct < 35 ? 'mint' : pct < 60 ? 'butter' : 'peach');

export const testScore = (scores) => Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);

/** Sons sous le seuil du vert (80), du plus faible au moins faible, 3 au plus. */
export function weakSounds(targetScores) {
  const sums = new Map();
  for (const { sound, score } of targetScores) {
    const s = sums.get(sound) ?? [0, 0];
    sums.set(sound, [s[0] + score, s[1] + 1]);
  }
  return [...sums]
    .map(([sound, [total, n]]) => ({ sound, avg: total / n }))
    .filter((s) => s.avg < 80)
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 3)
    .map((s) => s.sound);
}

/** Plus petit score gagne ; un écart de `margin` points ou moins est un match nul. */
export function verdict(mine, theirs, margin) {
  const diff = Math.abs(mine - theirs);
  if (diff <= margin) return { result: 'draw', diff };
  return { result: mine < theirs ? 'win' : 'lose', diff };
}

export const NAME_PATTERN = /^[\p{L} '’-]{0,20}$/u;

/** /defi/61/?c=K7Q2M9TX → { score: 61, code: 'K7Q2M9TX' } ; null si ce n'est pas un défi. */
export function parseDuel(pathname, search) {
  const m = pathname.match(/\/defi\/(\d{1,3})\/?(?:index\.html)?$/);
  const code = new URLSearchParams(search).get('c');
  if (!m || Number(m[1]) > 100 || !/^[A-Z0-9]{8}$/.test(code ?? '')) return null;
  return { score: Number(m[1]), code };
}

/** Provenance (?utm_source=tiktok, ou l'ancien ?s=), ramenée aux caractères d'un jeton de campagne. */
export function parseSource(search) {
  const params = new URLSearchParams(search);
  const raw = params.get('utm_source') || params.get('s') || '';
  return raw.toLowerCase().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

/** Navigateur intégré d'une app, où le micro est souvent bloqué. */
export const isInApp = (ua) => /musical_ly|Bytedance|TikTok|trill|Instagram|FBAN|FBAV|Snapchat/i.test(ua);

/** Pourquoi le micro ne s'ouvre pas. `state` : réponse de navigator.permissions, si disponible. */
export function micProblem(error, state) {
  if (error?.name === 'NotFoundError' || error?.name === 'OverconstrainedError') return 'missing';
  if (error?.name === 'NotReadableError' || error?.name === 'AbortError') return 'busy';
  if (error?.name !== 'NotAllowedError' && error?.name !== 'SecurityError') return 'other';
  if (/system/i.test(error.message ?? '')) return 'system';
  if (state === 'denied') return 'blocked';
  return 'dismissed';
}

/** WAV PCM 16 bits mono (même en-tête que _shared/scoring/wav.ts de l'app). */
export function encodeWav(samples, sampleRate) {
  const out = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(out.buffer);
  const write = (o, s) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 32768 : v * 32767, true);
  }
  return out;
}
