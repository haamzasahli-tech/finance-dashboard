/* ============================================================
   API LAYER
   - demo : localStorage (donnees fictives)
   - n8n  : POST unique sur le workflow "PF Finance API"

   CACHE : les tables de reference (comptes, cartes, categories,
   personnes) changent rarement. On les met en cache 12h dans le
   navigateur pour eviter de saturer le quota Google Sheets.
   ============================================================ */

(function () {
  const CFG = window.PF_CONFIG;
  const LS_KEY = 'pf_demo_state_v1';
  const LS_REF = 'pf_refs_cache_v1';
  const REF_TTL_MS = 12 * 60 * 60 * 1000; // 12 heures

  function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

  function demoState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const fresh = deepClone(window.PF_MOCK);
    saveDemo(fresh);
    return fresh;
  }

  function saveDemo(state) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* ---------- Cache des references ---------- */
  function readRefCache() {
    try {
      const raw = localStorage.getItem(LS_REF);
      if (!raw) return null;
      const c = JSON.parse(raw);
      if (!c.ts || (Date.now() - c.ts) > REF_TTL_MS) return null;
      return c.data;
    } catch (e) { return null; }
  }

  function writeRefCache(data) {
    try {
      localStorage.setItem(LS_REF, JSON.stringify({ ts: Date.now(), data: data }));
    } catch (e) {}
  }

  /* ---------- Appel HTTP ---------- */
  async function call(payload) {
    const url = CFG.apiBase.replace(/\/$/, '') + '/pf-api';
    const headers = { 'Content-Type': 'application/json' };
    if (CFG.apiKey) headers['X-API-KEY'] = CFG.apiKey;

    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(payload) });
    } catch (e) {
      throw new Error('Impossible de joindre n8n. Verifie apiBase, que PF Finance API est actif, et le CORS.');
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error('Cle API refusee (401/403). Verifie apiKey dans config.js.');
    }
    if (res.status === 404) {
      throw new Error('Webhook introuvable (404). Le workflow PF Finance API est-il publie ?');
    }
    if (!res.ok) {
      let detail = '';
      try { const j = await res.json(); detail = j.message || (j.errors || []).join(', '); } catch (e) {}
      throw new Error('Erreur API ' + res.status + (detail ? ' : ' + detail : ''));
    }
    const json = await res.json();
    if (Array.isArray(json) && json.length === 1 && json[0] && json[0].json) return json[0].json;
    return json;
  }

  const api = {
    isDemo() { return CFG.mode !== 'n8n'; },

    async load() {
      if (this.isDemo()) {
        await new Promise(r => setTimeout(r, 120));
        return demoState();
      }

      // Une requete unique ; le cache evite de saturer Sheets si on recharge souvent
      const cached = readRefCache();
      const data = await call({ action: 'data', skipRefs: !!cached });

      const result = {
        transactions: data.transactions || [],
        accounts: (data.accounts && data.accounts.length) ? data.accounts : (cached ? cached.accounts : []),
        cards: (data.cards && data.cards.length) ? data.cards : (cached ? cached.cards : []),
        categories: (data.categories && data.categories.length) ? data.categories : (cached ? cached.categories : []),
        people: (data.people && data.people.length) ? data.people : (cached ? cached.people : [])
      };

      // Rafraichir le cache si on a recu des donnees fraiches
      if (result.accounts.length) {
        writeRefCache({
          accounts: result.accounts, cards: result.cards,
          categories: result.categories, people: result.people
        });
      }
      return result;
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
      if (!data.ok) throw new Error((data.errors || ['Echec de la mise a jour']).join(' · '));
      return data.transaction || txn;
    },

    clearCache() { try { localStorage.removeItem(LS_REF); } catch (e) {} },
    async resetDemo() { localStorage.removeItem(LS_KEY); }
  };

  window.PF = window.PF || {};
  window.PF.api = api;
})();
