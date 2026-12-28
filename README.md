# Zéro Accent : site public

Accueil, test d'accent web, duel, pages légales et d'aide. Servi aujourd'hui par GitHub Pages depuis
la branche `main` : https://olabagency.github.io/zero-accent-site/

Cahier des charges : [`docs/cahier-des-charges-test-accent-web.pdf`](docs/cahier-des-charges-test-accent-web.pdf)

## Contenu

- `test/` : test en 3 phrases ; `defi/` et `defi/0/` à `defi/100/` : duel, une page par note pour l'aperçu du lien
- `confidentialite/`, `conditions/`, `support/`, `suppression/`, `mentions-legales/` : pages exigées par les boutiques
- `assets/` : code du test (modules JavaScript sans dépendance), textes, réglages
- `og/` : images d'aperçu des liens
- `scripts/build.mjs` : régénère les couleurs, les pages de défi et les images
- `tests/` : `npm test` (calculs) et `node tests/e2e.mjs` (parcours dans Chromium)

La source des pages légales était le dossier `site/` du dépôt de l'app. Ce dépôt a maintenant de
l'avance : ne pas recopier `site/` par-dessus, cela supprimerait les ajouts.

## Régénérer

```bash
node --experimental-strip-types scripts/build.mjs --app ../zero-accent --images
```

`--images` demande Playwright. Sans options, seules les pages sont réécrites.

## Mode démo et mise en ligne

Tant que `apiUrl` est vide dans `assets/config.js`, les notes sont **simulées**, la voix ne quitte pas
le téléphone et les pages du test sont en `noindex`. Un défi de démo lit la note dans l'adresse.

Avant l'ouverture au public :

- [ ] serveur ci-dessous écrit dans le dépôt de l'app, puis `apiUrl` et `anonKey` remplis et pages régénérées
- [ ] `appStoreUrl` rempli (app publiée)
- [ ] domaine `zeroaccent.app` branché sur un hébergement autorisant un usage commercial (le cahier des
      charges propose Cloudflare ; GitHub Pages ne convient pas), mentions légales à jour
- [ ] aperçus de lien vérifiés dans WhatsApp, iMessage et Instagram (ils pointent vers `zeroaccent.app`)
- [ ] confidentialité et conditions relues
- [ ] micro testé sur de vrais téléphones, dont TikTok et Instagram (lot W0)

## Ce que le serveur doit fournir

`POST {apiUrl}/functions/v1/…`, avec `apikey`, `Authorization: Bearer <anonKey>` et, après l'accord,
`x-visit-token`. CORS limité au domaine du site, ces en-têtes autorisés.

| Fonction | Envoi | Réponse |
| --- | --- | --- |
| `web` `visit` | `consent_at`, `source` | `{ token }` |
| `assess` (multipart) | `audio` (WAV 16 kHz mono), `sentence_id`, `client_attempt_id`, `mode=web`, `duel_code` | `{ status: "ok", attempt_id, accent_pct, words: [{ text, score, color, target?: { sound, span, score } }], duel_attempts_left? }` ou `{ status: "rejected", reason }` |
| `web` `duel_create` | `attempt_id`, `name` | `{ code, score }` (8 caractères A–Z, 0–9) |
| `web` `duel_get` | `code` | `{ score, name, draw_margin, attempts_left }` ; 404 si expiré ou effacé |
| `web` `feedback` | `value` : `harsh`, `fair`, `lenient` | `{}` |
| `web` `event` | `name`, `source`, `value?` | `{}` |
| `web` `erase` | | `{}` |

Erreurs : 401 jeton invalide ; 429 avec `error: "busy"` (plafond du jour) ou autre (limite personnelle) ;
5xx service en panne.

La phrase `web_announce` (`assets/content.js`) reste à créer dans le contenu de l'app et à valider avec
`deno task content:check`.

## Pas encore fait

Classement des villes (lot W4, après 10 000 tests), contrôle anti-robot Turnstile, e-mail « Bientôt sur
Android », ligne par événement dans la page d'administration de l'app, inscription du lot dans
`docs/SPEC.md`.

## Police

Bricolage Grotesque (SIL Open Font License, `assets/bricolage-LICENSE.txt`), servie depuis le site.
