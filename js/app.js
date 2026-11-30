/* ============================================================
   APP — état, calculs, rendu, événements
   ============================================================ */

(function () {
  const Cfg = window.PF_CONFIG;
  const api = window.PF.api;
  const charts = window.PF.charts;
  const fmtMoney = charts.fmtMoney;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const TYPE_LABEL = { EXPENSE: 'Dépense', INCOME: 'Revenu', TRANSFER: 'Transfert', WITHDRAWAL: 'Retrait' };
  const TYPE_CLASS = { EXPENSE: 'tag-expense', INCOME: 'tag-income', TRANSFER: 'tag-transfer', WITHDRAWAL: 'tag-withdrawal' };
  const PM_LABEL = { CASH: 'Cash', CARD: 'Carte', BANK_TRANSFER: 'Virement', OTHER: 'Autre' };
  const PM_LABEL_SHORT = { CASH: 'Cash', CARD: 'Carte', BANK_TRANSFER: 'Virement', OTHER: 'Autre' };
  const STATUS_LABEL = { SAVED: 'Enregistrée', PENDING: 'En attente', CANCELLED: 'Annulée', ERROR: 'Erreur' };
  const STATUS_CLASS = { SAVED: 'tag-saved', PENDING: 'tag-pending', CANCELLED: 'tag-cancelled', ERROR: 'tag-error' };

  const state = {
    db: null,
    view: 'overview',
    filters: { from: '', to: '', type: '', category: '', payment: '', card: '', account: '', person: '', search: '' },
    sort: { key: 'date', dir: 'desc' },
    page: 1,
    pageSize: 15,
    current: null
  };

  /* ================= Helpers ================= */

  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  function parseDate(s) {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  function today() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function isoDate(d) { return d.toISOString().slice(0, 10); }
  function sameMonth(d, ref) { return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth(); }
  function monthKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function monthLabel(d) { return MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function shortDate(s) {
    const d = parseDate(s);
    if (!d) return '—';
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
  function round3(v) { return Math.round(v * 1000) / 1000; }

  /* ================= Business rules (identiques au bot) ================= */

  function savedOnly(txs) { return txs.filter(t => t.status === 'SAVED'); }

  function accountBalances() {
    const db = state.db;
    const out = {};
    db.accounts.forEach(a => { out[a.account_id] = { account: a, balance: num(a.initial_balance), income: 0, expense: 0 }; });
    if (!out.acc_cash) out.acc_cash = { account: { account_id: 'acc_cash', account_name: 'Cash', account_type: 'CASH', currency: 'TND', initial_balance: 0 }, balance: 0, income: 0, expense: 0 };

    savedOnly(db.transactions).forEach(t => {
      const amt = num(t.amount);
      const from = t.account_id;
      const to = t.to_account_id;
      if (t.type === 'EXPENSE' && out[from]) { out[from].balance -= amt; out[from].expense += amt; }
      if (t.type === 'INCOME' && out[from]) { out[from].balance += amt; out[from].income += amt; }
      if (t.type === 'WITHDRAWAL') {
        if (out[from]) { out[from].balance -= amt; }
        if (out.acc_cash) { out.acc_cash.balance += amt; }
      }
      if (t.type === 'TRANSFER') {
        if (out[from]) out[from].balance -= amt;
        if (out[to]) out[to].balance += amt;
      }
    });
    return out;
  }

  function summarize(txs) {
    const s = { income: 0, expense: 0, transfer: 0, withdrawal: 0, count: txs.length };
    txs.forEach(t => {
      const a = num(t.amount);
      if (t.type === 'EXPENSE') s.expense += a;
      else if (t.type === 'INCOME') s.income += a;
      else if (t.type === 'TRANSFER') s.transfer += a;
      else if (t.type === 'WITHDRAWAL') s.withdrawal += a;
    });
    return s;
  }

  /* ================= Données filtrées ================= */

  function filtered() {
    const f = state.filters;
    const q = f.search.trim().toLowerCase();
    return state.db.transactions.filter(t => {
      if (f.type && t.type !== f.type) return false;
      if (f.category && t.category_id !== f.category) return false;
      if (f.payment && t.payment_method !== f.payment) return false;
      if (f.card && t.card_id !== f.card) return false;
      if (f.account && t.account_id !== f.account && t.to_account_id !== f.account) return false;
      if (f.person && t.person_id !== f.person) return false;
      if (f.from && String(t.date) < f.from) return false;
      if (f.to && String(t.date) > f.to) return false;
      if (q) {
        const hay = [t.description, t.merchant, t.category_name, t.subcategory, t.person_name,
          t.card_name, t.account_name, t.to_account_name, t.amount, t.raw_input, t.receipt_no]
          .join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function sorted(list) {
    const { key, dir } = state.sort;
    const mult = dir === 'asc' ? 1 : -1;
    return list.slice().sort((a, b) => {
      let va, vb;
      if (key === 'amount') { va = num(a.amount); vb = num(b.amount); }
      else if (key === 'type') { va = a.type || ''; vb = b.type || ''; }
      else { va = String(a.date || ''); vb = String(b.date || ''); }
      if (va < vb) return -1 * mult;
      if (va > vb) return 1 * mult;
      return 0;
    });
  }

  /* ================= Vue d'ensemble ================= */

  function renderOverview() {
    const db = state.db;
    const now = today();
    const balances = accountBalances();

    const totalBalance = Object.values(balances).reduce((s, x) => s + x.balance, 0);
    const cash = balances.acc_cash ? balances.acc_cash.balance : 0;
    const bank = Object.entries(balances)
      .filter(([id, x]) => id !== 'acc_cash' && x.account.account_type !== 'CASH')
      .reduce((s, [, x]) => s + x.balance, 0);

    const monthTx = savedOnly(db.transactions).filter(t => { const d = parseDate(t.date); return d && sameMonth(d, now); });
    const monthSum = summarize(monthTx);

    $('#kpi-total').textContent = fmtMoney(totalBalance);
    $('#kpi-total-hint').textContent = db.accounts.length + ' comptes suivis';
    $('#kpi-income').textContent = fmtMoney(monthSum.income);
    $('#kpi-income-hint').textContent = monthLabel(now);
    $('#kpi-expense').textContent = fmtMoney(monthSum.expense);
    $('#kpi-expense-hint').textContent = monthTx.filter(t => t.type === 'EXPENSE').length + ' transactions';
    const savings = monthSum.income - monthSum.expense;
    const savEl = $('#kpi-savings');
    savEl.textContent = fmtMoney(savings);
    savEl.style.color = savings >= 0 ? 'var(--green)' : 'var(--red)';
    $('#kpi-savings-hint').textContent = monthSum.income ? Math.round((savings / monthSum.income) * 100) + '% des revenus' : 'Aucun revenu ce mois';
    $('#kpi-cash').textContent = fmtMoney(cash);
    $('#kpi-bank').textContent = fmtMoney(bank);
    $('#page-sub').textContent = monthLabel(now);

    renderMonthlyFlow();
    renderCategoryChart(monthTx);
    renderExpenseTrend();
    renderPaymentChart(monthTx);
    renderCardChart(monthTx);
    renderAccountChart(monthTx);
    renderMerchantChart(monthTx);
    renderPersonChart();
    renderRecent();
  }

  function lastMonths(n) {
    const out = [];
    const now = today();
    for (let i = n - 1; i >= 0; i--) out.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
    return out;
  }

  function renderMonthlyFlow() {
    const months = lastMonths(6);
    const income = [], expense = [];
    months.forEach(m => {
      const txs = savedOnly(state.db.transactions).filter(t => { const d = parseDate(t.date); return d && sameMonth(d, m); });
      const s = summarize(txs);
      income.push(round3(s.income));
      expense.push(round3(s.expense));
    });
    charts.flow('chart-monthly-flow', months.map(m => MONTHS[m.getMonth()]), income, expense);
  }

  function groupSum(txs, keyFn, valFn) {
    const map = new Map();
    txs.forEach(t => {
      const k = keyFn(t);
      if (!k) return;
      map.set(k, (map.get(k) || 0) + (valFn ? valFn(t) : num(t.amount)));
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }

  function renderCategoryChart(monthTx) {
    const expenses = monthTx.filter(t => t.type === 'EXPENSE');
    const groups = groupSum(expenses, t => t.category_name || 'Autre');
    if (!groups.length) return emptyChart('chart-category');
    const top = groups.slice(0, 8);
    const rest = groups.slice(8).reduce((s, g) => s + g[1], 0);
    if (rest > 0) top.push(['Autres', rest]);
    charts.donut('chart-category', top.map(g => g[0]), top.map(g => round3(g[1])));
  }

  function renderExpenseTrend() {
    const months = lastMonths(6);
    const values = months.map(m => {
      const txs = savedOnly(state.db.transactions).filter(t => { const d = parseDate(t.date); return d && sameMonth(d, m); });
      return round3(summarize(txs).expense);
    });
    charts.line('chart-expense-trend', months.map(m => MONTHS[m.getMonth()]), values);
  }

  function renderPaymentChart(monthTx) {
    const expenses = monthTx.filter(t => t.type === 'EXPENSE');
    const groups = groupSum(expenses, t => PM_LABEL[t.payment_method] || (t.payment_method ? t.payment_method : 'Non précisé'));
    if (!groups.length) return emptyChart('chart-payment');
    charts.donut('chart-payment', groups.map(g => g[0]), groups.map(g => round3(g[1])), { legend: 'bottom' });
  }

  function renderCardChart(monthTx) {
    const groups = groupSum(monthTx.filter(t => t.type === 'EXPENSE' && t.card_id), t => t.card_name);
    if (!groups.length) return emptyChart('chart-card');
    charts.hbar('chart-card', groups.slice(0, 6).map(g => g[0]), groups.slice(0, 6).map(g => round3(g[1])), PF.charts.COLORS.violet, { thin: true });
  }

  function renderAccountChart(monthTx) {
    const groups = groupSum(monthTx.filter(t => t.type === 'EXPENSE'), t => t.account_name);
    if (!groups.length) return emptyChart('chart-account');
    charts.hbar('chart-account', groups.slice(0, 6).map(g => g[0]), groups.slice(0, 6).map(g => round3(g[1])), PF.charts.COLORS.teal, { thin: true });
  }

  function renderMerchantChart(monthTx) {
    const groups = groupSum(monthTx.filter(t => t.type === 'EXPENSE' && t.merchant), t => t.merchant);
    if (!groups.length) return emptyChart('chart-merchant');
    charts.hbar('chart-merchant', groups.slice(0, 7).map(g => g[0]), groups.slice(0, 7).map(g => round3(g[1])), PF.charts.COLORS.amber, { thin: true });
  }

  function renderPersonChart() {
    const groups = groupSum(savedOnly(state.db.transactions).filter(t => t.type === 'INCOME' && t.person_name), t => t.person_name);
    if (!groups.length) return emptyChart('chart-person');
    charts.hbar('chart-person', groups.slice(0, 7).map(g => g[0]), groups.slice(0, 7).map(g => round3(g[1])), PF.charts.COLORS.green, { thin: true });
  }

  function emptyChart(id) {
    const el = document.getElementById(id);
    if (!el) return;
    charts.destroy(id);
    const parent = el.parentElement;
    if (!parent.querySelector('.chart-empty')) {
      const div = document.createElement('div');
      div.className = 'empty chart-empty';
      div.textContent = 'Aucune donnée sur la période';
      parent.appendChild(div);
    }
  }

  function clearEmptyMarkers() {
    $$('.chart-empty').forEach(e => e.remove());
  }

  function amountClass(t) {
    if (t.type === 'EXPENSE') return 'amount-out';
    if (t.type === 'INCOME') return 'amount-in';
    return 'amount-neutral';
  }

  function amountPrefix(t) {
    if (t.type === 'EXPENSE') return '−';
    if (t.type === 'INCOME') return '+';
    return '';
  }

  function renderRecent() {
    const list = sorted(savedOnly(state.db.transactions)).slice(0, 6);
    const box = $('#recent-list');
    if (!list.length) { box.innerHTML = '<div class="empty">Aucune transaction</div>'; return; }
    box.innerHTML = list.map(t => {
      const title = t.description || t.merchant || t.category_name || TYPE_LABEL[t.type];
      const meta = [shortDate(t.date), t.category_name || TYPE_LABEL[t.type], PM_LABEL[t.payment_method] || ''].filter(Boolean).join(' · ');
      return '<div class="mini-row" data-id="' + esc(t.transaction_id) + '">' +
        '<div class="mini-main"><div class="mini-title">' + esc(title) + '</div><div class="mini-meta">' + esc(meta) + '</div></div>' +
        '<div class="mini-amt ' + amountClass(t) + '">' + amountPrefix(t) + fmtMoney(t.amount) + '</div></div>';
    }).join('');
  }

  /* ================= Transactions ================= */

  function renderTransactions() {
    const rows = sorted(filtered());
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * state.pageSize;
    const page = rows.slice(start, start + state.pageSize);

    const body = $('#txn-body');
    if (!page.length) {
      body.innerHTML = '<tr><td colspan="11"><div class="empty">Aucune transaction ne correspond aux filtres</div></td></tr>';
    } else {
      body.innerHTML = page.map(t => {
        const receipt = t.receipt_url
          ? '<a class="receipt-link" href="' + esc(t.receipt_url) + '" target="_blank" rel="noopener" title="Voir le reçu" data-stop="1">' +
            '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4V4zm2 2v12h12V6H6zm2 2h8v2H8V8zm0 4h8v2H8v-2z"/></svg></a>'
          : '<span class="muted">—</span>';
        return '<tr data-id="' + esc(t.transaction_id) + '">' +
          '<td>' + shortDate(t.date) + '</td>' +
          '<td><span class="tag ' + (TYPE_CLASS[t.type] || '') + '">' + esc(TYPE_LABEL[t.type] || t.type) + '</span></td>' +
          '<td class="num ' + amountClass(t) + '">' + amountPrefix(t) + fmtMoney(t.amount) + '</td>' +
          '<td>' + esc(t.category_name || '—') + (t.subcategory ? ' <span class="muted">/ ' + esc(t.subcategory) + '</span>' : '') + '</td>' +
          '<td class="wrap">' + esc(t.description || t.merchant || '—') + (t.merchant && t.description ? ' <span class="muted">· ' + esc(t.merchant) + '</span>' : '') + '</td>' +
          '<td>' + esc(PM_LABEL_SHORT[t.payment_method] || '—') + '</td>' +
          '<td>' + esc(t.card_name || '—') + '</td>' +
          '<td>' + esc(t.account_name || '—') + (t.to_account_name ? ' → ' + esc(t.to_account_name) : '') + '</td>' +
          '<td>' + esc(t.person_name || '—') + '</td>' +
          '<td class="center">' + receipt + '</td>' +
          '<td><span class="tag ' + (STATUS_CLASS[t.status] || '') + '">' + esc(STATUS_LABEL[t.status] || t.status) + '</span></td>' +
          '</tr>';
      }).join('');
    }

    $('#pager-info').textContent = total + ' transaction' + (total > 1 ? 's' : '') +
      (total ? ' · page ' + state.page + ' / ' + pages : '');
    $('#prev-page').disabled = state.page <= 1;
    $('#next-page').disabled = state.page >= pages;
  }

  function fillFilterOptions() {
    const db = state.db;
    const opt = (list, valueKey, labelKey) => list.map(x =>
      '<option value="' + esc(x[valueKey]) + '">' + esc(x[labelKey]) + '</option>').join('');

    $('#f-category').innerHTML = '<option value="">Toutes</option>' + opt(db.categories, 'category_id', 'category_name');
    $('#f-card').innerHTML = '<option value="">Toutes</option>' + opt(db.cards, 'card_id', 'card_name');
    $('#f-account').innerHTML = '<option value="">Tous</option>' + opt(db.accounts, 'account_id', 'account_name');
    $('#f-person').innerHTML = '<option value="">Toutes</option>' + opt(db.people, 'person_id', 'name');

    // preserve current values
    const f = state.filters;
    $('#f-type').value = f.type; $('#f-category').value = f.category; $('#f-payment').value = f.payment;
    $('#f-card').value = f.card; $('#f-account').value = f.account; $('#f-person').value = f.person;
    $('#f-from').value = f.from; $('#f-to').value = f.to; $('#f-search').value = f.search;
  }

  /* ================= Comptes ================= */

  function renderAccounts() {
    const balances = accountBalances();
    const grid = $('#accounts-grid');
    grid.innerHTML = Object.values(balances).map(x => {
      const a = x.account;
      const isCash = a.account_type === 'CASH';
      const pill = isCash ? 'Cash' : (a.bank || a.account_type);
      return '<article class="tile">' +
        '<div class="tile-top"><span class="tile-name">' + esc(a.account_name) + '</span>' +
        '<span class="badge" style="background:var(--surface-2);color:var(--text-3)">' + esc(pill) + '</span></div>' +
        '<span class="tile-sub">' + esc(a.account_type) + (a.currency ? ' · ' + esc(a.currency) : '') + '</span>' +
        '<div class="tile-balance ' + (x.balance < 0 ? 'neg' : '') + '">' + fmtMoney(x.balance) + '</div>' +
        '<div class="tile-meta"><span>Revenus : ' + fmtMoney(x.income) + '</span><span>Dépenses : ' + fmtMoney(x.expense) + '</span></div>' +
        '</article>';
    }).join('');
  }

  /* ================= Cartes ================= */

  function renderCards() {
    const grid = $('#cards-grid');
    const classes = ['v1', 'v2', 'v3', 'v4'];
    grid.innerHTML = state.db.cards.map((c, i) => {
      const acc = state.db.accounts.find(a => a.account_id === c.linked_account_id);
      const spent = savedOnly(state.db.transactions)
        .filter(t => t.type === 'EXPENSE' && t.card_id === c.card_id)
        .reduce((s, t) => s + num(t.amount), 0);
      return '<article class="bank-card ' + classes[i % 4] + '">' +
        '<span class="bc-bank">' + esc(c.bank || 'Carte') + ' · ' + esc(c.card_type || '') + '</span>' +
        '<span class="bc-name">' + esc(c.card_name) + '</span>' +
        '<span class="bc-num">•••• •••• •••• ' + esc(c.last4 || '••••') + '</span>' +
        '<span class="bc-foot"><span>Compte : ' + esc(acc ? acc.account_name : '—') + '</span><span>Total dépensé : ' + fmtMoney(spent) + '</span></span>' +
        '</article>';
    }).join('') || '<div class="empty">Aucune carte configurée</div>';
  }

  /* ================= Catégories ================= */

  function renderCategories() {
    const colors = PF.charts.PALETTE;
    const build = (type) => {
      const cats = state.db.categories.filter(c => c.type === type);
      const monthTx = savedOnly(state.db.transactions).filter(t => {
        const d = parseDate(t.date);
        return d && sameMonth(d, today()) && t.category_id;
      });
      return cats.map((c, i) => {
        const sum = monthTx.filter(t => t.category_id === c.category_id).reduce((s, t) => s + num(t.amount), 0);
        return '<div class="list-row"><span class="lr-name">' +
          '<i class="dotcat" style="background:' + colors[i % colors.length] + '"></i>' + esc(c.category_name) + '</span>' +
          '<span class="lr-val">' + fmtMoney(sum) + '</span></div>';
      }).join('') || '<div class="empty">Aucune catégorie</div>';
    };
    $('#cat-expense').innerHTML = build('EXPENSE');
    $('#cat-income').innerHTML = build('INCOME');
  }

  /* ================= Personnes ================= */

  function renderPeople() {
    const rows = state.db.people.map(p => {
      const txs = savedOnly(state.db.transactions).filter(t => t.type === 'INCOME' && t.person_id === p.person_id);
      const total = txs.reduce((s, t) => s + num(t.amount), 0);
      return '<tr data-person="' + esc(p.person_id) + '">' +
        '<td>' + esc(p.name) + '</td>' +
        '<td class="num amount-in">' + fmtMoney(total) + '</td>' +
        '<td class="num">' + txs.length + '</td>' +
        '<td class="wrap">' + esc(p.notes || '—') + '</td>' +
        '<td>' + (p.active ? '<span class="tag tag-saved">Actif</span>' : '<span class="tag tag-cancelled">Inactif</span>') + '</td>' +
        '</tr>';
    }).join('');
    $('#people-body').innerHTML = rows || '<tr><td colspan="5"><div class="empty">Aucune personne</div></td></tr>';
  }

  /* ================= Navigation ================= */

  const VIEW_TITLES = {
    overview: ['Vue d\'ensemble', ''],
    transactions: ['Transactions', 'Rechercher, filtrer, modifier'],
    accounts: ['Comptes', 'Soldes calculés depuis les transactions'],
    cards: ['Cartes', ''],
    categories: ['Catégories', 'Mois en cours'],
    people: ['Personnes', '']
  };

  function setView(view) {
    state.view = view;
    $$('.view').forEach(v => { v.hidden = v.id !== 'view-' + view; });
    $$('.nav-item').forEach(b => b.classList.toggle('is-active', b.dataset.view === view));
    const [title] = VIEW_TITLES[view] || ['', ''];
    $('#page-title').textContent = title;
    // Vue d'ensemble : sous-titre = mois courant (écrit par renderOverview)
    if (view === 'overview') {
      state.subLocked = false;
      clearEmptyMarkers();
      renderOverview();
    } else {
      $('#page-sub').textContent = VIEW_TITLES[view][1] || '';
    }
    if (window.innerWidth <= 860) $('#sidebar').classList.remove('is-open');
    if (view === 'transactions') renderTransactions();
    if (view === 'accounts') renderAccounts();
    if (view === 'cards') renderCards();
    if (view === 'categories') renderCategories();
    if (view === 'people') renderPeople();
  }

  /* ================= Drawer (détail) ================= */

  function openDrawer(txId) {
    const t = state.db.transactions.find(x => x.transaction_id === txId);
    if (!t) return;
    state.current = t;

    $('#drawer-title').textContent = TYPE_LABEL[t.type] || 'Transaction';
    const rows = [
      ['Date', shortDate(t.date)],
      ['Type', TYPE_LABEL[t.type] || t.type],
      ['Montant', t.amount + ' ' + (t.currency || Cfg.currency)],
      ['Catégorie', (t.category_name || '—') + (t.subcategory ? ' / ' + t.subcategory : '')],
      ['Description', t.description || '—'],
      ['Marchand', t.merchant || '—'],
      ['Paiement', PM_LABEL[t.payment_method] || '—'],
      ['Carte', t.card_name || '—'],
      ['Compte', t.account_name || '—'],
      ['Destination', t.to_account_name || '—'],
      ['Personne', t.person_name || '—'],
      ['Source', t.source || '—'],
      ['N° reçu', t.receipt_no || '—'],
      ['Statut', STATUS_LABEL[t.status] || t.status],
      ['Saisie', t.input_mode || '—'],
      ['Confiance', t.confidence != null ? Math.round(num(t.confidence) * 100) + ' %' : '—'],
      ['Message original', t.raw_input || '—'],
      ['Erreur', t.error_note || '—']
    ];

    let html = '<div class="detail-hero">' +
      '<div class="detail-amount ' + amountClass(t) + '">' + amountPrefix(t) + fmtMoney(t.amount) + '</div>' +
      '<div class="detail-sub">' + esc(shortDate(t.date) + ' · ' + (t.category_name || TYPE_LABEL[t.type] || '')) + '</div>' +
      '</div><dl class="dl">' +
      rows.filter(r => r[1] && r[1] !== '—').map(r => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>').join('') +
      '</dl>';

    if (t.receipt_url) {
      const isImg = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(t.receipt_url) || /drive\.google\.com/.test(t.receipt_url);
      html += '<div class="receipt-box">' +
        (isImg ? '<img src="' + esc(t.receipt_url) + '" alt="Reçu" loading="lazy" onerror="this.style.display=\'none\'" />' : '') +
        '<a href="' + esc(t.receipt_url) + '" target="_blank" rel="noopener">Ouvrir le reçu ↗</a>' +
        (t.receipt_filename ? ' <span class="muted">(' + esc(t.receipt_filename) + ')</span>' : '') +
        '</div>';
    }

    $('#drawer-body').innerHTML = html;
    $('#drawer').hidden = false;
    $('#drawer-overlay').hidden = false;
  }

  function closeDrawer() {
    $('#drawer').hidden = true;
    $('#drawer-overlay').hidden = true;
    state.current = null;
  }

  /* ================= Modal (édition) ================= */

  function optionList(list, valueKey, labelKey, current) {
    return list.map(x => {
      const sel = String(x[valueKey]) === String(current || '') ? ' selected' : '';
      return '<option value="' + esc(x[valueKey]) + '"' + sel + '>' + esc(x[labelKey]) + '</option>';
    }).join('');
  }

  function openModal(t) {
    if (!t) { toast('Les nouvelles transactions s\'ajoutent depuis Telegram. Ici tu peux modifier une transaction existante.'); return; }
    const base = t;

    state.current = base;
    $('#modal-title').textContent = 'Modifier la transaction';
    $('#m-id').value = base.transaction_id || '';
    $('#m-type').value = base.type || 'EXPENSE';
    $('#m-amount').value = base.amount;
    $('#m-date').value = base.date || isoDate(today());
    $('#m-currency').value = base.currency || Cfg.currency;
    $('#m-subcategory').value = base.subcategory || '';
    $('#m-description').value = base.description || '';
    $('#m-merchant').value = base.merchant || '';
    $('#m-payment').value = base.payment_method || '';
    $('#m-source').value = base.source || '';
    $('#m-status').value = base.status || 'SAVED';
    $('#m-receipt-no').value = base.receipt_no || '';

    $('#m-category').innerHTML = '<option value="">—</option>' + optionList(state.db.categories, 'category_id', 'category_name', base.category_id);
    $('#m-card').innerHTML = '<option value="">—</option>' + optionList(state.db.cards, 'card_id', 'card_name', base.card_id);
    $('#m-account').innerHTML = '<option value="">—</option>' + optionList(state.db.accounts, 'account_id', 'account_name', base.account_id);
    $('#m-to-account').innerHTML = '<option value="">—</option>' + optionList(state.db.accounts, 'account_id', 'account_name', base.to_account_id);
    $('#m-person').innerHTML = '<option value="">—</option>' + optionList(state.db.people, 'person_id', 'name', base.person_id);

    $('#form-error').hidden = true;
    $('#modal-save').disabled = false;
    $('#drawer').hidden = true; $('#drawer-overlay').hidden = true;
    $('#modal').hidden = false;
    $('#modal-overlay').hidden = false;
    toggleTransferFields();
  }

  function closeModal() {
    $('#modal').hidden = true;
    $('#modal-overlay').hidden = true;
  }

  function toggleTransferFields() {
    const isTransfer = $('#m-type').value === 'TRANSFER';
    $('#field-to-account').style.display = isTransfer ? '' : 'none';
  }

  function readForm() {
    const id = $('#m-id').value;
    const t = state.db.transactions.find(x => x.transaction_id === id);
    if (!t) throw new Error('Transaction introuvable');

    const type = $('#m-type').value;
    const amount = Number($('#m-amount').value);
    if (!isFinite(amount) || amount <= 0) throw new Error('Le montant doit être supérieur à 0.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test($('#m-date').value)) throw new Error('Date invalide.');

    const categoryId = $('#m-category').value;
    const cat = state.db.categories.find(c => c.category_id === categoryId);
    const cardId = $('#m-card').value;
    const card = state.db.cards.find(c => c.card_id === cardId);
    const accId = $('#m-account').value;
    const acc = state.db.accounts.find(a => a.account_id === accId);
    const toId = $('#m-to-account').value;
    const toAcc = state.db.accounts.find(a => a.account_id === toId);
    const personId = $('#m-person').value;
    const person = state.db.people.find(p => p.person_id === personId);

    if (type === 'TRANSFER') {
      if (!accId) throw new Error('Un transfert nécessite un compte source.');
      if (!toId) throw new Error('Un transfert nécessite un compte destination.');
      if (accId === toId) throw new Error('Le compte source et destination doivent être différents.');
    }
    const pm = $('#m-payment').value;
    if (type === 'EXPENSE' && pm === 'CARD' && !cardId) {
      throw new Error('Paiement par carte : choisis une carte (ou change le moyen de paiement).');
    }

    return Object.assign({}, t, {
      type,
      amount,
      date: $('#m-date').value,
      currency: $('#m-currency').value.trim().toUpperCase() || Cfg.currency,
      category_id: categoryId,
      category_name: cat ? cat.category_name : '',
      subcategory: $('#m-subcategory').value.trim(),
      description: $('#m-description').value.trim(),
      merchant: $('#m-merchant').value.trim(),
      payment_method: type === 'TRANSFER' ? 'BANK_TRANSFER' : pm,
      card_id: cardId,
      card_name: card ? card.card_name : '',
      account_id: accId,
      account_name: acc ? acc.account_name : '',
      to_account_id: type === 'TRANSFER' ? toId : '',
      to_account_name: type === 'TRANSFER' && toAcc ? toAcc.account_name : '',
      person_id: personId,
      person_name: person ? person.name : '',
      source: $('#m-source').value.trim(),
      status: $('#m-status').value,
      receipt_no: $('#m-receipt-no').value.trim()
    });
  }

  async function saveForm(ev) {
    ev.preventDefault();
    const btn = $('#modal-save');
    const errBox = $('#form-error');
    errBox.hidden = true;
    try {
      const updated = readForm();
      btn.disabled = true;
      btn.textContent = 'Enregistrement…';
      const saved = await api.updateTransaction(updated);
      const i = state.db.transactions.findIndex(x => x.transaction_id === saved.transaction_id);
      if (i !== -1) state.db.transactions[i] = saved;
      closeModal();
      toast('Transaction mise à jour', 'ok');
      setView(state.view);
    } catch (e) {
      errBox.textContent = e.message;
      errBox.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Enregistrer';
    }
  }

  /* ================= Toast ================= */

  let toastTimer = null;
  function toast(msg, kind) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
  }

  /* ================= Événements ================= */

  function bindEvents() {
    $$('.nav-item').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
    $$('[data-goto]').forEach(b => b.addEventListener('click', () => setView(b.dataset.goto)));

    $('#menu-btn').addEventListener('click', () => $('#sidebar').classList.toggle('is-open'));

    $('#refresh-btn').addEventListener('click', () => load(true));
    $('#add-btn').addEventListener('click', () => toast('Ajoute une transaction depuis Telegram. Ici tu peux modifier, corriger ou annuler une transaction existante.'));

    // Filtres
    const onFilter = (id, key) => {
      const el = $(id);
      el.addEventListener('input', () => { state.filters[key] = el.value; state.page = 1; renderTransactions(); });
      el.addEventListener('change', () => { state.filters[key] = el.value; state.page = 1; renderTransactions(); });
    };
    onFilter('#f-from', 'from'); onFilter('#f-to', 'to'); onFilter('#f-type', 'type');
    onFilter('#f-category', 'category'); onFilter('#f-payment', 'payment'); onFilter('#f-card', 'card');
    onFilter('#f-account', 'account'); onFilter('#f-person', 'person'); onFilter('#f-search', 'search');

    $('#f-reset').addEventListener('click', () => {
      state.filters = { from: '', to: '', type: '', category: '', payment: '', card: '', account: '', person: '', search: '' };
      state.page = 1;
      fillFilterOptions();
      renderTransactions();
    });

    // Tri
    $$('#txn-table th.sortable').forEach(th => th.addEventListener('click', () => {
      const key = th.dataset.sort;
      if (state.sort.key === key) state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
      else state.sort = { key, dir: 'desc' };
      renderTransactions();
    }));

    // Pagination
    $('#prev-page').addEventListener('click', () => { state.page = Math.max(1, state.page - 1); renderTransactions(); });
    $('#next-page').addEventListener('click', () => { state.page++; renderTransactions(); });

    // Ouverture du détail (délégation)
    document.addEventListener('click', (ev) => {
      const stop = ev.target.closest('[data-stop]');
      if (stop) return;
      const row = ev.target.closest('[data-id]');
      if (row && row.dataset.id) { openDrawer(row.dataset.id); return; }
      const mini = ev.target.closest('.mini-row');
      if (mini && mini.dataset.id) { openDrawer(mini.dataset.id); }
    });

    $('#drawer-close').addEventListener('click', closeDrawer);
    $('#drawer-overlay').addEventListener('click', closeDrawer);
    $('#drawer-edit').addEventListener('click', () => { if (state.current) openModal(state.current); });
    $('#drawer-cancel').addEventListener('click', () => {
      if (!state.current) return;
      if (!confirm('Annuler cette transaction ? Elle restera visible avec le statut « Annulée » et ne comptera plus dans les totaux.')) return;
      const t = Object.assign({}, state.current, { status: 'CANCELLED' });
      const id = t.transaction_id;
      api.updateTransaction(t).then(saved => {
        const i = state.db.transactions.findIndex(x => x.transaction_id === id);
        if (i !== -1) state.db.transactions[i] = saved;
        closeDrawer();
        toast('Transaction annulée', 'ok');
        setView(state.view);
      }).catch(e => toast(e.message, 'err'));
    });

    $('#modal-close').addEventListener('click', closeModal);
    $('#modal-cancel').addEventListener('click', closeModal);
    $('#modal-overlay').addEventListener('click', closeModal);
    $('#m-type').addEventListener('change', toggleTransferFields);
    $('#txn-form').addEventListener('submit', saveForm);

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { closeDrawer(); closeModal(); }
    });
  }

  /* ================= Chargement ================= */

  function setConn(kind, label) {
    const el = $('#conn-status');
    el.className = 'conn ' + kind;
    el.querySelector('.conn-label').textContent = label;
  }

  async function load(manual) {
    if (manual) toast('Actualisation…');
    setConn('', 'Chargement…');
    try {
      state.db = await api.load();
      const demo = api.isDemo();
      $('#demo-badge').hidden = !demo;
      setConn(demo ? 'demo' : 'ok', demo ? 'Mode démo · localStorage' : 'Connecté à n8n');
      fillFilterOptions();
      clearEmptyMarkers();
      setView(state.view);
      if (manual) toast('Données actualisées', 'ok');
    } catch (e) {
      setConn('err', 'Hors ligne');
      toast(e.message, 'err');
      console.error(e);
      if (!state.db) {
        // en cas d'échec au premier chargement, on garde un état vide propre
        state.db = { transactions: [], accounts: [], cards: [], categories: [], people: [] };
        fillFilterOptions();
        setView('overview');
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    load(false);
  });
})();
