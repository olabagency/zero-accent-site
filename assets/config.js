// Réglages du test web. Rien de secret ici : ce fichier est lu par le navigateur.
// Les quotas, seuils et la marge du match nul sont tenus par le serveur (scoring_config).
export const config = {
  /** Adresse du projet Supabase (https://xxxx.supabase.co). Vide : mode démo, notes simulées. */
  apiUrl: '',
  /** Clé publique « anon » du projet. */
  anonKey: '',
  /** Lien App Store de la campagne. Vide : « Bientôt sur l’App Store ». */
  appStoreUrl: '',
  /** Domaine écrit sur l’image de story et dans les aperçus de lien. */
  domain: 'zeroaccent.app',
  /** Utilisés seulement en démo ; en ligne, le serveur renvoie ses propres valeurs. */
  demo: { drawMargin: 3, duelAttempts: 3 },
};
