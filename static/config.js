// Réglages du test web. Rien de secret ici : ce fichier est lu par le navigateur.
// Les quotas, seuils et la marge du match nul sont tenus par le serveur (scoring_config).
export const config = {
  /** Adresse du projet Supabase (https://xxxx.supabase.co). Vide : le test annonce son ouverture. */
  apiUrl: 'https://fsgxouddglluplzeoppt.supabase.co',
  /** Clé publique « anon » du projet. */
  anonKey: 'sb_publishable_79AfK_30ZYGFc8hZreE04A_ILkRGS2i',
  /** Lien App Store de la campagne. Vide : « Bientôt sur l’App Store ». */
  appStoreUrl: '',
  /** Domaine écrit sur l’image de story et dans les aperçus de lien. */
  domain: 'zeroaccent.app',
};
