// Micro du navigateur → WAV 16 kHz mono, sans traitement (pour noter comme dans l'app).
import { encodeWav } from './logic.js';

export const MAX_MS = 15_000;
let ctx, loaded, stream, node, source, chunks;

/** À appeler depuis un appui : ouvre la demande de micro et prépare l'audio (exigé par iOS). */
export async function openMic() {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) throw new Error('unsupported');
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  // La demande de micro part en premier, sans attendre le chargement du reste.
  if (!stream?.active) {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  }
  loaded ??= ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url)).catch((e) => {
    loaded = undefined;
    throw e;
  });
  await loaded;
}

export function closeMic() {
  cancel();
  stream?.getTracks().forEach((track) => track.stop());
  stream = undefined;
}

export async function start() {
  await openMic();
  cancel();
  chunks = [];
  source = ctx.createMediaStreamSource(stream);
  node = new AudioWorkletNode(ctx, 'capture');
  node.port.onmessage = (e) => chunks.push(e.data);
  source.connect(node);
  node.connect(ctx.destination); // le processeur ne produit aucun son
}

function cancel() {
  source?.disconnect();
  node?.disconnect();
  if (node) node.port.onmessage = null;
  source = node = undefined;
}

/** @returns {Promise<{wav: Blob, ms: number, peak: number, clipped: number}>} */
export async function stop() {
  cancel();
  const rate = ctx.sampleRate;
  const length = Math.min(chunks.reduce((n, c) => n + c.length, 0), Math.floor((rate * MAX_MS) / 1000));
  const all = new Float32Array(length);
  let offset = 0;
  for (const c of chunks) {
    if (offset >= length) break;
    all.set(c.subarray(0, length - offset), offset);
    offset += c.length;
  }
  chunks = [];
  let peak = 0;
  let clipped = 0;
  for (const v of all) {
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (a >= 0.998) clipped++;
  }
  const ms = (length / rate) * 1000;
  let mono = all;
  if (length && rate !== 16000) {
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil((length * 16000) / rate)), 16000);
    const buffer = off.createBuffer(1, length, rate);
    buffer.copyToChannel(all, 0);
    const src = off.createBufferSource();
    src.buffer = buffer;
    src.connect(off.destination);
    src.start();
    mono = (await off.startRendering()).getChannelData(0);
  }
  return { wav: new Blob([encodeWav(mono, 16000)], { type: 'audio/wav' }), ms, peak, clipped: length ? clipped / length : 0 };
}
