// Les 3 phrases du test et les 6 sons mesurés (cahier des charges, « Règles du jeu »).
// Sources : content/sentences.json et content/sounds.json du dépôt de l'app.

export const SOUNDS = {
  TH_VOICELESS: { label: 'Le th sourd', ipa: 'θ', examples: 'think, three', emoji: '🐍', short: 'ton th' },
  TH_VOICED: { label: 'Le th sonore', ipa: 'ð', examples: 'this, mother', emoji: '🐝', short: 'ton th sonore' },
  H: { label: 'Le h soufflé', ipa: 'h', examples: 'house, hello', emoji: '💨', short: 'ton h' },
  I_SHORT: { label: 'Le i court', ipa: 'ɪ', examples: 'ship, live', emoji: '🐑', short: 'ton i court' },
  R: { label: 'Le r américain', ipa: 'ɹ', examples: 'red, very', emoji: '🦁', short: 'ton r' },
  SCHWA: { label: 'Les voyelles faibles', ipa: 'ə', examples: 'about, today', emoji: '🍌', short: 'tes voyelles faibles' },
};

/** targets : [index du mot, début, fin, son] */
export const SENTENCES = [
  {
    id: 'j13_04',
    text: 'I think the big red bus is here.',
    fr: 'Je crois que le grand bus rouge est là.',
    targets: [[1, 0, 2, 'TH_VOICELESS'], [3, 1, 2, 'I_SHORT'], [4, 0, 1, 'R']],
  },
  {
    id: 'diag_02',
    text: 'Harry has a happy horse.',
    fr: 'Harry a un cheval heureux.',
    targets: [[0, 0, 1, 'H'], [1, 0, 1, 'H'], [3, 0, 1, 'H'], [4, 0, 1, 'H']],
  },
  {
    // À créer dans le contenu de l'app, puis à valider avec `deno task content:check`.
    id: 'web_announce',
    text: 'Ladies and gentlemen, welcome aboard this flight.',
    fr: 'Mesdames et messieurs, bienvenue à bord de ce vol.',
    targets: [[4, 0, 1, 'SCHWA'], [5, 0, 2, 'TH_VOICED']],
  },
];

/** L'annonce de bord : phrase du duel et troisième phrase du test. */
export const DUEL = 2;
