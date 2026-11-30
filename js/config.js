/* ============================================================
   CONFIGURATION — c'est le SEUL fichier à modifier.
   ============================================================
   MODE 'demo'  → données fictives, aucun n8n nécessaire (pour voir le design)
   MODE 'n8n'   → vraies données depuis ton workflow n8n "PF Finance API"
   ============================================================ */

window.PF_CONFIG = {
  // 1) Passe à 'n8n' quand le workflow API est installé et actif
  mode: 'demo',

  // 2) L'URL de base de ton n8n (sans slash final).
  //    Si tu utilises n8n Cloud : https://TON-NOM.app.n8n.cloud/webhook
  //    Si n8n self-hosted    : https://ton-domaine.com/webhook
  apiBase: 'https://YOUR-N8N-DOMAIN/webhook',

  // 3) La même valeur que la variable d'environnement PF_API_KEY côté n8n.
  //    Laisse vide si tu n'as pas encore configuré la clé (mais ce n'est PAS sûr).
  apiKey: '',

  // Affichage
  currency: 'TND',
  locale: 'fr-TN',
  timezone: 'Africa/Tunis'
};
