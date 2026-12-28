// Provenance du visiteur et comptage des arrivées, sans identifiant ni stockage.
import * as api from './api.js';
import { parseSource } from './logic.js';

export const source = parseSource(location.search);

/** Une « visite » = une arrivée depuis l'extérieur ; passer d'une page du site à l'autre n'en crée pas. */
export function countVisit() {
  if (!document.referrer.startsWith(`${location.origin}/`)) api.event('web_visit', source);
}

export function withSource(href) {
  const url = new URL(href, location.href);
  if (source) url.searchParams.set('utm_source', source);
  return url.href;
}
