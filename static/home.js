// Page d'accueil : jeu d'écoute, explorateur des sons, bouton collant. Seule la visite est comptée.
import { countVisit, source, withSource } from './track.js';

const root = new URL('../', import.meta.url);
countVisit();
// La provenance suit le visiteur jusqu'au test.
if (source) for (const a of document.querySelectorAll('a[href="test/"], a[href="defi/"]')) a.href = withSource(a.href);
const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => Object.assign(document.createElement(tag), { className: className ?? '', textContent: text ?? '' });

const player = new Audio();
function play(word) {
  player.src = new URL(`static/words/${word}.mp3`, root);
  player.play().catch(() => {});
}

// ---- Jeu d'écoute ----

const ROUNDS = [['ship', 'sheep'], ['think', 'sink'], ['hair', 'air']];
let round = 0;
let points = 0;
let answer;

function newRound() {
  answer = ROUNDS[round][Math.floor(Math.random() * 2)];
  $('game-progress').textContent = `Mot ${round + 1} sur ${ROUNDS.length}`;
  $('game-feedback').textContent = '';
  $('game-next').hidden = true;
  $('game-play').hidden = false;
  $('game-choices').replaceChildren(...ROUNDS[round].map((word) => {
    const button = el('button', 'choice', word);
    button.type = 'button';
    button.lang = 'en';
    button.addEventListener('click', () => choose(word));
    return button;
  }));
}

function choose(word) {
  const right = word === answer;
  if (right) points++;
  for (const b of $('game-choices').children) {
    b.disabled = true;
    if (b.textContent === answer) b.classList.add('right');
    else if (b.textContent === word) b.classList.add('wrong');
  }
  $('game-feedback').textContent = right ? 'Bien entendu 👂' : `Raté : c’était « ${answer} ».`;
  $('game-next').textContent = round === ROUNDS.length - 1 ? 'Voir mon score' : 'Mot suivant';
  $('game-next').hidden = false;
}

function finish() {
  $('game-progress').textContent = 'Ton oreille';
  $('game-play').hidden = true;
  $('game-next').textContent = 'Rejouer';
  const total = el('p', 'total', `${points} sur ${ROUNDS.length}`);
  const line = el('p', 'muted', 'Entendre, c’est une chose. Et quand c’est toi qui parles ?');
  const cta = el('a', 'btn', 'Faire le test 🎙️');
  cta.href = 'test/';
  $('game-choices').replaceChildren(total, line, cta);
  $('game-feedback').textContent = '';
}

$('game-play').addEventListener('click', () => play(answer));
$('game-next').addEventListener('click', () => {
  if (round === ROUNDS.length) { round = 0; points = 0; return newRound(); }
  round++;
  round === ROUNDS.length ? finish() : newRound();
});
newRound();

// ---- Les 6 sons (content/sounds.json de l'app) ----

const SOUNDS = [
  ['🐍', 'Le th sourd', 'θ', 'think', 'Dit s, f ou t', 'Bout de la langue entre les dents, souffle sans voix.'],
  ['🐝', 'Le th sonore', 'ð', 'this', 'Dit z ou d', 'Même position que le th sourd, mais avec la voix.'],
  ['💨', 'Le h soufflé', 'h', 'hair', 'Ne le prononce pas', 'Souffle comme pour faire de la buée sur une vitre.'],
  ['🐑', 'Le i court', 'ɪ', 'ship', 'Dit le même i que dans sheep', 'Le i court est bref et relâché, presque un é.'],
  ['🦁', 'Le r américain', 'ɹ', 'red', 'R du fond de la gorge', 'Langue recourbée vers l’arrière, sans toucher le palais.'],
  ['🍌', 'Les voyelles faibles', 'ə', 'about', 'Prononce chaque voyelle en entier', 'La syllabe non accentuée se dit à peine, comme un petit « e ».'],
];

const tabs = SOUNDS.map(([emoji, label], i) => {
  const tab = el('button', 'tab', `${emoji} ${label.replace(/^Les? /, '')}`);
  Object.assign(tab, { type: 'button', id: `tab-${i}` });
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', 'sound-panel');
  tab.addEventListener('click', () => select(i));
  tab.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = (i + step + SOUNDS.length) % SOUNDS.length;
    select(next);
    tabs[next].focus();
  });
  return tab;
});
$('sound-tabs').append(...tabs);

function select(index) {
  const [, label, ipa, word, habit, tip] = SOUNDS[index];
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', i === index);
    tab.tabIndex = i === index ? 0 : -1;
  });
  const listen = el('button', 'btn lilac', `▶ Écouter « ${word} »`);
  listen.type = 'button';
  listen.addEventListener('click', () => play(word));
  const trap = el('p', 'trap');
  trap.append(el('strong', '', 'Le piège : '), habit);
  const fix = el('p', 'fix');
  fix.append(el('strong', '', 'Le geste : '), tip);
  $('sound-panel').setAttribute('aria-labelledby', `tab-${index}`);
  $('sound-panel').replaceChildren(el('p', 'ipa', `/${ipa}/`), el('h3', '', label), trap, fix, listen);
}
select(0);

// ---- Bouton collant sur téléphone, une fois la bannière passée ----

new IntersectionObserver(([entry]) => $('sticky').classList.toggle('on', !entry.isIntersecting && entry.boundingClientRect.top < 0))
  .observe(document.querySelector('.hero .btn'));
