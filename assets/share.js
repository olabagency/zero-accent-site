// Image de story 1080 × 1920, dessinée dans le navigateur d'après la carte de partage de l'app.
import { config } from './config.js';
import { ringName } from './logic.js';
import { t } from './texts.js';

export async function storyImage({ score, words, tag, demo }) {
  await document.fonts.load('800 100px Bricolage');
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const c = canvas.getContext('2d');
  const box = (x, y, w, h, r, fill, stroke) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 4; c.stroke(); }
  };
  const text = (value, x, y, size, color = v('--text'), align = 'center') => {
    c.font = `800 ${size}px Bricolage, sans-serif`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(value, x, y);
    return c.measureText(value).width;
  };
  box(0, 0, 1080, 1920, 0, v('--bg'));
  const logo = new Image();
  logo.src = new URL('../logo.svg', import.meta.url);
  await logo.decode();
  c.drawImage(logo, 90, 150, 100, 100);
  text(t.brand, 215, 202, 58, v('--text'), 'left');

  c.font = '800 46px Bricolage, sans-serif';
  const tagWidth = c.measureText(tag).width + 80;
  box(540 - tagWidth / 2, 360, tagWidth, 96, 48, v('--mint'));
  text(tag, 540, 410, 46);

  c.beginPath();
  c.arc(540, 800, 280, 0, Math.PI * 2);
  c.fillStyle = v('--surface');
  c.fill();
  c.lineWidth = 46;
  c.strokeStyle = v(`--${ringName(score)}`);
  c.stroke();
  text(`${score} %`, 540, 770, 170);
  text(t.ofAccent, 540, 920, 52, v('--text-muted'));

  // mots en pastilles, centrés ligne par ligne
  c.font = '800 52px Bricolage, sans-serif';
  const rows = [[]];
  let width = 0;
  for (const w of words) {
    const wide = c.measureText(w.text).width + 56;
    if (width + wide > 900 && rows.at(-1).length) { rows.push([]); width = 0; }
    rows.at(-1).push({ ...w, wide });
    width += wide + 18;
  }
  rows.forEach((row, i) => {
    let x = 540 - (row.reduce((n, w) => n + w.wide + 18, -18)) / 2;
    const y = 1170 + i * 112;
    for (const w of row) {
      box(x, y, w.wide, 92, 30, v(w.color === 'green' ? '--surface' : w.color === 'orange' ? '--butter' : '--peach'), v('--border'));
      text(w.text, x + w.wide / 2, y + 48, 52);
      x += w.wide + 18;
    }
  });

  text(t.storyFooter, 540, 1580, 64);
  const address = `${config.domain}/defi`;
  c.font = '800 66px Bricolage, sans-serif';
  const pill = c.measureText(address).width + 100;
  box(540 - pill / 2, 1650, pill, 130, 65, v('--text'));
  text(address, 540, 1718, 66, v('--surface'));
  if (demo) text(t.storyDemo, 540, 1850, 40, v('--text-muted'));

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'));
}
