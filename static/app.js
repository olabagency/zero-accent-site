// Écrans du test (/test/) et du duel (/defi/). Une seule page en mémoire : rien à relire.
import * as api from './api.js';
import * as mic from './audio.js';
import { config } from './config.js';
import { DUEL, SENTENCES, SOUNDS } from './content.js';
import { isInApp, micProblem, NAME_PATTERN, parseDuel, ringName, testScore, verdict, weakSounds } from './logic.js';
import { storyImage } from './share.js';
import { t } from './texts.js';
import { countVisit, source, withSource } from './track.js';

const root = new URL('../', import.meta.url);
const app = document.getElementById('app');
const state = { flow: 'test', readings: [null, null, null], duel: null, duelTries: 0 };
const track = (name, extra) => api.event(name, source, extra);
const url = (path) => withSource(new URL(path, root));

/** Petit constructeur d'éléments ; le texte passe toujours par des nœuds texte. */
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (value !== false && value != null) el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}
const button = (label, onclick, kind = 'primary') => h('button', { type: 'button', class: `btn ${kind}`, onclick }, label);
const pill = (label, color = 'lilac') => h('p', { class: `pill ${color}` }, label);
const note = (label) => h('p', { class: 'note' }, label);

function show(...children) {
  app.replaceChildren(
    h('header', { class: 'brand' }, h('a', { href: url('./') }, h('img', { src: new URL('logo.svg', root), alt: '' }), t.brand)),
    ...children.flat().filter(Boolean),
  );
  window.scrollTo(0, 0);
  const heading = app.querySelector('h1');
  if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
}

function dialog(...children) {
  const el = h('dialog', { onclose: () => el.remove() }, ...children);
  document.body.append(el);
  el.showModal();
  return el;
}

function ring(score, size = '') {
  return h('div', { class: `ring ${ringName(score)} ${size}`, role: 'img', 'aria-label': `${score} % ${t.ofAccent}` },
    h('strong', null, String(score), h('small', null, '%')));
}

// ---- Accord et micro ----

/** Appuyer sur le bouton de départ vaut accord : la ligne placée dessous le dit (consentNote). */
let consenting = false;
async function askConsent(then) {
  if (api.hasConsent()) return prepareMic(then);
  if (consenting) return;
  consenting = true;
  const opening = mic.openMic().catch((e) => e); // tout de suite, pendant l'appui (iOS)
  try {
    await api.consent(source);
  } catch (e) {
    return showError(e, () => askConsent(then));
  } finally {
    consenting = false;
  }
  track('web_consent');
  const failed = await opening;
  failed ? micBlocked(failed, () => prepareMic(then)) : ready(then);
}

const consentNote = () => !api.hasConsent() && h('p', { class: 'note legal' }, t.consentLine,
  h('a', { href: new URL('confidentialite/#test-web', root), target: '_blank' }, t.privacy), '.');

async function prepareMic(then) {
  try {
    await mic.openMic();
  } catch (e) {
    return micBlocked(e, () => prepareMic(then));
  }
  ready(then);
}

function ready(then) {
  track('web_mic_ready');
  then();
}

async function micBlocked(error, retry) {
  track('web_mic_blocked');
  if (isInApp(navigator.userAgent)) {
    const browser = /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'Safari' : 'Chrome';
    const copy = button(t.copy, () => copyText(location.href, copy));
    return show(h('h1', null, t.openIn(browser)), h('p', { class: 'lead' }, t.openInHint), copy);
  }
  const permission = await navigator.permissions?.query({ name: 'microphone' }).catch(() => null);
  const [why, ...steps] = t.micHelp[micProblem(error, permission?.state)];
  show(h('h1', null, t.micDeniedTitle), h('p', { class: 'lead' }, why),
    steps.length ? h('ol', { class: 'help' }, steps.map((step) => h('li', null, step))) : '',
    button(t.retry, retry));
  // Autorisé dans les réglages : on reprend sans attendre un nouvel appui.
  if (permission) permission.onchange = () => { if (permission.state === 'granted') { permission.onchange = null; retry(); } };
}

async function copyText(value, control) {
  try {
    await navigator.clipboard.writeText(value);
    control.textContent = t.copied;
  } catch {
    control.replaceWith(h('input', { class: 'field', readonly: true, value, 'aria-label': t.copy, onfocus: (e) => e.target.select() }));
  }
}

// ---- Accueil ----

function home() {
  mic.closeMic();
  const sample = [['I'], ['think', 'peach'], ['the'], ['big', 'butter'], ['red', 'peach'], ['bus'], ['is'], ['here.']];
  show(
    pill(t.tag),
    h('h1', null, t.title),
    h('p', { class: 'lead' }, t.subtitle),
    h('section', { class: 'card', 'aria-label': t.example },
      h('p', { class: 'caption' }, t.example),
      h('div', { class: 'sample' }, ring(68, 'small'), h('p', null, h('strong', null, t.exampleTitle), h('br'), t.exampleSub)),
      h('p', { class: 'words' }, sample.map(([w, c]) => h('span', { class: c ?? '' }, w))),
    ),
    h('div', { class: 'bottom' },
      button(t.cta, () => askConsent(() => { state.flow = 'test'; nextSentence(); })),
      note(t.reassurance)),
    h('section', { class: 'faq' }, t.faq.map(([q, a]) => h('details', null, h('summary', null, q), h('p', null, a)))),
    consentNote(),
  );
}

// ---- Lecture ----

const nextSentence = () => {
  const index = state.readings.findIndex((r) => !r);
  index === -1 ? result() : reading(index);
};

function highlighted(sentence) {
  return sentence.text.split(' ').flatMap((word, i) => {
    const target = sentence.targets.find((x) => x[0] === i);
    const space = i ? ' ' : '';
    if (!target) return [space + word];
    const [, a, b] = target;
    return [space + word.slice(0, a), h('mark', null, word.slice(a, b)), word.slice(b)];
  });
}

function reading(index) {
  const sentence = SENTENCES[index];
  const status = h('p', { class: 'mic-status', 'aria-live': 'polite' }, t.hold);
  const micButton = h('button', { type: 'button', class: 'mic', 'aria-label': t.hold });
  micButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 0 0-7 0v5A3.5 3.5 0 0 0 12 15Zm-6.5-4v.5a6.5 6.5 0 0 0 13 0V11M12 18v3m-3 0h6"/></svg>';

  let phase = 'idle'; // idle → starting → recording → sending
  let pressedAt = 0;
  let tapMode = false;
  let releasedEarly = false;
  let timer;

  const begin = async () => {
    phase = 'starting';
    releasedEarly = false;
    try {
      await mic.start();
    } catch (e) {
      return micBlocked(e, () => prepareMic(() => reading(index)));
    }
    phase = 'recording';
    micButton.classList.add('on');
    status.textContent = tapMode ? t.recordingTap : t.recording;
    timer = setTimeout(end, mic.MAX_MS);
    if (releasedEarly && !tapMode) end();
  };
  const end = async () => {
    if (phase !== 'recording') return;
    phase = 'sending';
    clearTimeout(timer);
    micButton.classList.remove('on');
    micButton.disabled = true;
    status.textContent = t.sending;
    send(index, await mic.stop(), crypto.randomUUID());
  };
  const release = () => {
    if (!pressedAt) return;
    const short = performance.now() - pressedAt < 400;
    pressedAt = 0;
    if (short) { // appui bref : mode touche
      tapMode = true;
      if (phase === 'recording') status.textContent = t.recordingTap;
    } else if (phase === 'recording') end();
    else releasedEarly = true;
  };
  micButton.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    micButton.setPointerCapture(e.pointerId);
    if (phase === 'recording') return end();
    if (phase === 'idle') { pressedAt = performance.now(); tapMode = false; begin(); }
  });
  micButton.addEventListener('pointerup', release);
  micButton.addEventListener('pointercancel', release);
  micButton.addEventListener('contextmenu', (e) => e.preventDefault());
  micButton.addEventListener('click', (e) => {
    if (e.detail !== 0) return; // clavier et lecteur d'écran : un appui démarre, un autre arrête
    if (phase === 'recording') end();
    else if (phase === 'idle') { tapMode = true; begin(); }
  });

  show(
    state.flow === 'duel' ? pill(t.duelChip, 'mint') : pill(t.chip(index + 1)),
    h('h1', { class: 'sentence', lang: 'en' }, highlighted(sentence)),
    h('p', { class: 'lead' }, sentence.fr),
    h('p', null, t.readHint),
    state.flow === 'test' ? h('div', { class: 'steps', 'aria-hidden': 'true' }, [0, 1, 2].map((i) => h('i', { class: state.readings[i] ? 'done' : '' }))) : '',
    h('div', { class: 'bottom center' }, micButton, status, note(t.voiceNotKept)),
  );
}

async function send(index, recording, attemptId) {
  let res;
  const duelCode = state.flow === 'duel' ? state.duel?.code : undefined;
  try {
    res = await api.assess(index, recording, attemptId, duelCode);
  } catch (e) {
    // L'enregistrement reste en mémoire et repart avec « Réessayer ».
    return showError(e, () => send(index, recording, attemptId));
  }
  if (res.status === 'rejected') {
    return show(h('h1', null, t.rejectedTitle), h('p', { class: 'lead' }, t.rejected[res.reason] ?? res.message),
      button(t.retry, () => reading(index)));
  }
  state.readings[index] = res;
  if (state.flow !== 'duel') return scored(index, res);
  if (state.duel) return played(res);
  solo(res);
}

function showError(error, retry) {
  const code = error?.code ?? 'UNKNOWN';
  if (code === 'GONE') {
    state.duel = null;
    return show(h('h1', null, t.errors.GONE), button(t.startOwn, () => { location.href = url('defi/'); }));
  }
  const final = code === 'QUOTA' || code === 'BUSY' || code === 'DUEL_LIMIT';
  show(h('h1', null, t.errors[code] ?? t.errors.UNKNOWN), final ? storeButton() : button(t.retry, retry));
}

const coloredWords = (words) => h('p', { class: 'words', lang: 'en' }, words.map((w) =>
  h('span', { class: w.color === 'orange' ? 'butter' : w.color === 'red' ? 'peach' : '' }, w.text)));

function clue(words, label) {
  const worst = words.filter((w) => w.target && w.target.score < 80).sort((a, b) => a.target.score - b.target.score)[0];
  const short = worst && SOUNDS[worst.target.sound]?.short;
  if (!short) return h('p', { class: 'clue ok' }, t.noClue);
  return h('p', { class: 'clue' }, '👀 ', h('strong', null, label), t.clueText(short, worst.text.replace(/[.,]$/, '')));
}

function scored(index, res) {
  const last = state.readings.every(Boolean);
  show(
    pill(t.chip(index + 1)),
    h('h1', { class: 'sr-only' }, `${res.accent_pct} % ${t.ofAccent}`),
    h('section', { class: 'card' }, coloredWords(res.words), h('p', { class: 'caption' }, t.legend)),
    clue(res.words, t.clue),
    h('div', { class: 'bottom' }, button(last ? t.seeResult : t.next, nextSentence)),
  );
}

// ---- Résultat ----

function storeButton(label = t.fix) {
  if (/Android/.test(navigator.userAgent)) return h('p', { class: 'note' }, t.android);
  if (!config.appStoreUrl) return h('p', { class: 'note' }, t.soon);
  const store = new URL(config.appStoreUrl);
  if (source) store.searchParams.set('ct', source); // lien de campagne Apple
  return h('a', { class: 'btn plain', href: store.href, onclick: () => track('web_store_click') }, label);
}

function result() {
  mic.closeMic();
  const all = state.readings;
  const score = testScore(all.map((r) => r.accent_pct));
  const weak = weakSounds(all.flatMap((r) => r.words.filter((w) => w.target).map((w) => w.target)));
  if (!state.completed) { state.completed = true; track('web_test_completed'); }

  const number = h('span', null, '0');
  const circle = ring(score);
  circle.querySelector('strong').firstChild.replaceWith(number);
  const began = performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(function climb(now) {
    const p = reduced ? 1 : Math.min(1, Math.max(0, now - began) / 900);
    number.textContent = String(Math.round(score * p));
    if (p < 1) requestAnimationFrame(climb);
  });

  const thanks = h('div', { class: 'choices' }, t.feedbackOptions.map(([value, label]) =>
    button(label, () => {
      track('web_feedback', { value });
      thanks.replaceChildren(note(t.thanks));
    }, 'chip')));

  show(
    h('h1', { class: 'reveal' }, t.revealLabel),
    circle,
    h('p', { class: 'lead center' }, t.lower),
    h('h2', { class: 'kicker' }, weak.length ? t.soundsTitle(weak.length) : t.noSound),
    weak.map((code) => {
      const s = SOUNDS[code];
      return h('div', { class: 'sound' }, h('span', { class: 'ipa' }, `/${s.ipa}/`),
        h('span', null, h('strong', null, s.label), h('br'), h('small', { lang: 'en' }, s.examples)),
        h('span', { 'aria-hidden': 'true' }, s.emoji));
    }),
    h('p', { class: 'announce' }, t.announceScore(all[DUEL].accent_pct)),
    button(t.challenge, () => challenge(all[DUEL])),
    button(t.share, () => shareStory(score, all[DUEL].words, t.storyTagTest), 'secondary'),
    storeButton(),
    h('section', { class: 'card feedback' }, h('p', null, t.feedback), thanks),
    button(t.erase, eraseTest, 'link'),
  );
}

async function eraseTest() {
  try {
    await api.erase();
  } catch (e) {
    return showError(e, eraseTest);
  }
  state.readings = [null, null, null];
  state.completed = false;
  state.best = null;
  show(h('h1', null, t.erased), button(t.restart, home));
}

// ---- Partage et défi ----

async function shareStory(score, words, tag) {
  try {
    const blob = await storyImage({ score, words, tag });
    const file = new File([blob], 'zero-accent.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
    const href = URL.createObjectURL(blob);
    h('a', { href, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  } catch (e) {
    if (e.name !== 'AbortError') dialog(h('p', null, t.shareFailed), h('form', { method: 'dialog' }, h('button', { class: 'btn plain' }, t.close)));
  }
}

function challenge(attempt) {
  const input = h('input', { class: 'field', id: 'name', maxlength: 20, autocomplete: 'given-name', placeholder: t.optional });
  const error = h('p', { class: 'field-error', 'aria-live': 'polite' });
  const submit = button(t.send, async () => {
    const name = input.value.trim();
    if (!NAME_PATTERN.test(name)) { error.textContent = t.nameError; return; }
    submit.disabled = true;
    let duel;
    try {
      duel = await api.createDuel(attempt, name);
    } catch (e) {
      submit.disabled = false;
      error.textContent = t.errors[e.code] ?? t.errors.UNKNOWN;
      return;
    }
    track('web_duel_created');
    offer(box, duel);
  });
  const box = dialog(h('label', { for: 'name' }, t.nameLabel), input, error, submit, button(t.close, () => box.close(), 'plain'));
}

/** La feuille de partage s'ouvre sur un nouvel appui : Safari refuse après un aller-retour réseau. */
function offer(box, duel) {
  // Les amis arrivés par ce lien comptent sous « defi », pas sous la provenance de l’envoyeur.
  const link = new URL(`defi/${duel.score}/?c=${duel.code}&utm_source=defi`, root).href;
  const message = t.shareText(duel.score, link);
  const copy = button(t.copy, () => copyText(link, copy), 'secondary');
  const whatsapp = h('a', { class: 'btn secondary', href: `https://wa.me/?text=${encodeURIComponent(message)}`, target: '_blank', rel: 'noopener' }, t.whatsapp);
  const native = navigator.share && button(t.challenge, () => navigator.share({ text: message }).catch(() => {}));
  box.replaceChildren(h('p', null, message), ...[native, copy, whatsapp, button(t.close, () => box.close(), 'plain')].filter(Boolean));
}

function duelLanding() {
  const duel = state.duel;
  const sentence = SENTENCES[DUEL];
  state.flow = 'duel';
  show(
    duel ? pill(t.receivedTag(duel.name), 'butter') : pill(t.duelChip, 'mint'),
    h('h1', null, duel ? t.receivedTitle(duel.name, duel.score) : t.soloTitle),
    h('p', { class: 'lead' }, duel ? t.rules : t.soloRules),
    h('section', { class: 'card' }, h('p', { class: 'caption' }, t.duelChip),
      h('p', { class: 'quote', lang: 'en' }, highlighted(sentence)), h('p', { class: 'caption' }, sentence.fr)),
    h('div', { class: 'bottom' },
      button(duel ? t.accept : t.soloAccept, () => askConsent(() => reading(DUEL))),
      note(duel ? t.noVoice(duel.name) : t.reassurance), consentNote()),
  );
}

const fullTest = () => button(t.full, () => { state.flow = 'test'; askConsent(nextSentence); }, 'secondary');

/** /defi/ sans adversaire : la note, puis le choix. */
function solo(res) {
  mic.closeMic();
  show(
    pill(t.duelChip, 'mint'),
    h('h1', { class: 'sr-only' }, `${res.accent_pct} % ${t.ofAccent}`),
    ring(res.accent_pct),
    h('p', { class: 'lead center' }, t.lower),
    h('section', { class: 'card' }, h('p', { class: 'caption' }, t.yourReading), coloredWords(res.words)),
    clue(res.words, t.duelClue),
    button(t.challenge, () => challenge(res)),
    button(t.share, () => shareStory(res.accent_pct, res.words, t.storyTag), 'plain'),
    fullTest(),
    note(t.fullHint),
  );
}

function played(res) {
  mic.closeMic();
  const duel = state.duel;
  state.duelTries += 1;
  // La meilleure lecture compte : note, mots et défi renvoyé viennent d'elle.
  if (!state.best || res.accent_pct < state.best.accent_pct) state.best = res;
  const best = state.best;
  state.readings[DUEL] = best;
  if (state.duelTries === 1) track('web_duel_played');
  const left = res.duel_attempts_left ?? duel.attempts_left - state.duelTries;
  const { result: outcome, diff } = verdict(best.accent_pct, duel.score, duel.draw_margin);
  const other = duel.name || t.opponent;
  const [chip, color, title] = {
    win: [t.win, 'mint', t.winTitle(diff, duel.name || 'ton adversaire')],
    lose: [t.lose(other), 'butter', t.loseTitle(diff)],
    draw: [t.draw, 'lilac', t.drawTitle],
  }[outcome];
  const person = (score, label) => h('figure', null, ring(score, 'small'), h('figcaption', null, label));

  show(
    pill(chip, color),
    h('h1', { class: 'center' }, title),
    h('div', { class: 'versus' }, person(best.accent_pct, t.you), person(duel.score, other)),
    h('section', { class: 'card' }, h('p', { class: 'caption' }, t.yourReading), coloredWords(best.words)),
    clue(best.words, t.duelClue),
    outcome === 'lose' && left > 0 ? button(t.retry, () => reading(DUEL)) : button(t.sendBack, () => challenge(best)),
    fullTest(),
    note(t.fullHint),
    button(t.share, () => shareStory(best.accent_pct, best.words, t.storyTag), 'plain'),
    storeButton(),
    button(t.erase, eraseTest, 'link'),
  );
}

// ---- Démarrage ----

async function boot() {
  if (!api.open) return show(h('h1', null, t.closedTitle), h('p', { class: 'lead' }, t.closed), h('a', { class: 'btn primary', href: url('./') }, t.back));
  if (document.body.dataset.page !== 'defi') return home();
  state.flow = 'duel';
  const params = parseDuel(location.pathname, location.search);
  if (!params) {
    return new URLSearchParams(location.search).has('c') ? showError({ code: 'GONE' }) : duelLanding();
  }
  try {
    state.duel = await api.readDuel(params);
  } catch (e) {
    return showError(e, boot);
  }
  track('web_duel_opened');
  duelLanding();
}

countVisit();
boot();
