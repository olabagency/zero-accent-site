import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeWav, micProblem, NAME_PATTERN, parseDuel, parseSource, ringName, testScore, verdict, weakSounds } from '../static/logic.js';

test('anneau et note du test', () => {
  assert.deepEqual([34, 35, 59, 60].map(ringName), ['mint', 'butter', 'butter', 'peach']);
  assert.equal(testScore([61, 64, 68]), 64);
});

test('sons : seulement sous 80, les plus faibles d’abord, 3 au plus', () => {
  const s = (sound, score) => ({ sound, score });
  assert.deepEqual(weakSounds([s('H', 80), s('R', 95)]), []);
  assert.deepEqual(weakSounds([s('H', 40), s('H', 60), s('R', 30), s('SCHWA', 79), s('TH_VOICED', 70)]), ['R', 'H', 'TH_VOICED']);
});

test('match nul jusqu’à la marge', () => {
  assert.deepEqual(verdict(48, 61, 3), { result: 'win', diff: 13 });
  assert.equal(verdict(68, 61, 3).result, 'lose');
  assert.equal(verdict(64, 61, 3).result, 'draw');
});

test('adresse d’un défi, provenance, prénom', () => {
  assert.deepEqual(parseDuel('/zero-accent-site/defi/61/', '?c=K7Q2M9TX'), { score: 61, code: 'K7Q2M9TX' });
  assert.equal(parseDuel('/defi/101/', '?c=K7Q2M9TX'), null);
  assert.equal(parseDuel('/defi/61/', '?c=abc'), null);
  assert.equal(parseSource('?s=tiktok-012'), 'tiktok-012');
  assert.equal(parseSource('?utm_source=TikTok.com&s=x'), 'tiktok-com');
  assert.equal(parseSource('?utm_source=<>'), '');
  assert.ok(NAME_PATTERN.test('Léa-Marie d’Arc'));
  assert.ok(!NAME_PATTERN.test('Léa <3'));
});

test('WAV 16 kHz : 15 secondes tiennent sous 600 Ko', () => {
  const wav = encodeWav(new Float32Array(16000 * 15), 16000);
  assert.ok(wav.length < 600 * 1024);
  assert.equal(new DataView(wav.buffer).getUint32(24, true), 16000);
});

test('cause du micro fermé', () => {
  const refused = (message) => ({ name: 'NotAllowedError', message });
  assert.equal(micProblem(refused('Permission denied'), 'denied'), 'blocked');
  assert.equal(micProblem(refused('Permission denied by system'), 'prompt'), 'system');
  assert.equal(micProblem(refused('Permission dismissed'), 'prompt'), 'dismissed');
  assert.equal(micProblem({ name: 'NotFoundError' }), 'missing');
  assert.equal(micProblem(new Error('unsupported')), 'other');
});
