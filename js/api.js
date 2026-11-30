/* ============================================================
   API LAYER
   Deux implémentations derrière la même interface :
   - demo : lit window.PF_MOCK et sauvegarde les modifications
            dans localStorage (donc l'édition marche vraiment)
   - n8n  : POST unique sur le workflow "PF Finance API"
              { action: 'data' }                 → toutes les données
              { action: 'update', transaction }  → mise à jour
   Interface :
     PF.api.load()               -> { transactions, accounts, cards, categories, people }
     PF.api.updateTransaction(t) -> transaction mise à jour
   ============================================================ */

(function () {
  const CFG = window.PF_CONFIG;

  /* ---------------- Stockage local (mode démo) ---------------- */
  const LS_KEY = 'pf_demo_state_v1';

  function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

  function demoState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* storage indisponible */ }
    const fresh = deepClone(window.PF_MOCK);
    saveDemo(fresh);
    return fresh;
  }

  function saveDemo(state) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  /* ---------------- Appel HTTP (mode n8n) ---------------- */
  async function call(payload) {
    const url = CFG.apiBase.replace(/\/$/, '') + '/pf-api';
    const headers = { 'Content-Type': 'application/json' };
    if (CFG.apiKey) headers['X-API-KEY'] = CFG.apiKey;

    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload)
      });
    } catch (e) {
      throw new Error('Impossible de joindre n8n. Vérifie "apiBase" dans config.js, que le workflow PF Finance API est actif, et que le CORS est autorisé.');
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error('Clé API refusée (401/403). Vérifie "apiKey" dans config.js et la variable PF_API_KEY dans n8n.');
    }
    if (res.status === 404) {
      throw new Error('Webhook introuvable (404). Le workflow PF Finance API est-il actif ? L\'URL se termine-t-elle par /webhook ?');
    }
    if (!res.ok) {
      let detail = '';
      try { const j = await res.json(); detail = (j.errors && j.errors.join(', ')) || j.message || ''; } catch (e) { /* ignore */ }
      throw new Error('Erreur API ' + res.status + (detail ? ' : ' + detail : ''));
    }
    const json = await res.json();
    // n8n renvoie parfois [{ json: {...} }]
    if (Array.isArray(json) && json.length === 1 && json[0] && json[0].json) return json[0].json;
    return json;
  }

  function uniqueBy(list, key) {
    const seen = new Set();
    return (list || []).filter(item => {
      const id = item && item[key];
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  /* ---------------- Interface publique ---------------- */
  const api = {
    isDemo() { return CFG.mode !== 'n8n'; },

    async load() {
      if (this.isDemo()) {
        await new Promise(r => setTimeout(r, 120)); // imite un appel réseau
        return demoState();
      }
      const data = await call({ action: 'data' });
      // Filet de sécurité : une même ligne ne doit jamais être comptée deux fois,
      // même si n8n renvoie des doublons (ex. lecture Sheets exécutée plusieurs fois).
      return {
        transactions: uniqueBy(data.transactions, 'transaction_id'),
        accounts: uniqueBy(data.accounts, 'account_id'),
        cards: uniqueBy(data.cards, 'card_id'),
        categories: uniqueBy(data.categories, 'category_id'),
        people: uniqueBy(data.people, 'person_id')
      };
    },

    async updateTransaction(txn) {
      if (this.isDemo()) {
        const state = demoState();
        const i = state.transactions.findIndex(t => t.transaction_id === txn.transaction_id);
        if (i === -1) throw new Error('Transaction introuvable');
        state.transactions[i] = Object.assign({}, state.transactions[i], txn);
        saveDemo(state);
        await new Promise(r => setTimeout(r, 150));
        return state.transactions[i];
      }
      const data = await call({ action: 'update', transaction: txn });
      if (!data.ok) throw new Error((data.errors || ['Échec de la mise à jour']).join(' · '));
      return data.transaction || txn;
    },

    async resetDemo() {
      localStorage.removeItem(LS_KEY);
    }
  };

  window.PF = window.PF || {};
  window.PF.api = api;
})();
