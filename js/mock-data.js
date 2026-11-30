/* ============================================================
   MOCK DATA — données fictives pour le mode démo.
   Reproduit exactement le schéma de la base (Phase 2).
   Supprimable une fois connecté à n8n.
   ============================================================ */

(function () {
  const today = new Date();
  // Dates locales (pas UTC !) — sinon un décalage de fuseau fait glisser
  // toute la démo sur le mois précédent.
  const pad2 = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const ym = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1);

  const accounts = [
    { account_id: 'acc_cash',    account_name: 'Cash',                 bank: '',       account_type: 'CASH',     currency: 'TND', initial_balance: 0,   active: true },
    { account_id: 'acc_courant', account_name: 'Compte courant',       bank: '',       account_type: 'CHECKING', currency: 'TND', initial_balance: 1200, active: true },
    { account_id: 'acc_epargne', account_name: 'Compte épargne',       bank: '',       account_type: 'SAVINGS',  currency: 'TND', initial_balance: 4500, active: true },
    { account_id: 'acc_biat_c',  account_name: 'BIAT Compte courant',  bank: 'BIAT',   account_type: 'CHECKING', currency: 'TND', initial_balance: 800,  active: true },
    { account_id: 'acc_biat_e',  account_name: 'BIAT Épargne',         bank: 'BIAT',   account_type: 'SAVINGS',  currency: 'TND', initial_balance: 2000, active: true }
  ];

  const cards = [
    { card_id: 'card_biat_visa',   card_name: 'BIAT Visa',           bank: 'BIAT',     card_type: 'VISA',       linked_account_id: 'acc_biat_c',  last4: '4821', active: true },
    { card_id: 'card_biat_mc',     card_name: 'BIAT Mastercard',     bank: 'BIAT',     card_type: 'MASTERCARD', linked_account_id: 'acc_biat_c',  last4: '7734', active: true },
    { card_id: 'card_ubci_visa',   card_name: 'UBCI Visa',           bank: 'UBCI',     card_type: 'VISA',       linked_account_id: 'acc_courant', last4: '1190', active: true },
    { card_id: 'card_attijari_mc', card_name: 'Attijari Mastercard', bank: 'Attijari', card_type: 'MASTERCARD', linked_account_id: 'acc_courant', last4: '6602', active: true }
  ];

  const categories = [
    { category_id: 'cat_food', category_name: 'Food', type: 'EXPENSE', active: true },
    { category_id: 'cat_transport', category_name: 'Transport', type: 'EXPENSE', active: true },
    { category_id: 'cat_tobacco', category_name: 'Tobacco', type: 'EXPENSE', active: true },
    { category_id: 'cat_groceries', category_name: 'Groceries', type: 'EXPENSE', active: true },
    { category_id: 'cat_bills', category_name: 'Bills', type: 'EXPENSE', active: true },
    { category_id: 'cat_shopping', category_name: 'Shopping', type: 'EXPENSE', active: true },
    { category_id: 'cat_health', category_name: 'Health', type: 'EXPENSE', active: true },
    { category_id: 'cat_entertainment', category_name: 'Entertainment', type: 'EXPENSE', active: true },
    { category_id: 'cat_personal', category_name: 'Personal', type: 'EXPENSE', active: true },
    { category_id: 'cat_subscriptions', category_name: 'Subscriptions', type: 'EXPENSE', active: true },
    { category_id: 'cat_car', category_name: 'Car', type: 'EXPENSE', active: true },
    { category_id: 'cat_house', category_name: 'House', type: 'EXPENSE', active: true },
    { category_id: 'cat_other_expense', category_name: 'Other', type: 'EXPENSE', active: true },
    { category_id: 'cat_salary', category_name: 'Salary', type: 'INCOME', active: true },
    { category_id: 'cat_reimbursement', category_name: 'Reimbursement', type: 'INCOME', active: true },
    { category_id: 'cat_freelance', category_name: 'Freelance', type: 'INCOME', active: true },
    { category_id: 'cat_gift', category_name: 'Gift Received', type: 'INCOME', active: true },
    { category_id: 'cat_other_income', category_name: 'Other Income', type: 'INCOME', active: true }
  ];

  const people = [
    { person_id: 'p_hamza', name: 'Hamza', notes: '', active: true },
    { person_id: 'p_ahmed', name: 'Ahmed', notes: '', active: true },
    { person_id: 'p_sonia', name: 'Sonia', notes: 'Collègue', active: true },
    { person_id: 'p_frere', name: 'Mon frère', notes: '', active: true }
  ];

  // Generates a realistic 6-month ledger
  const merchants = {
    Food: ['Restaurant Chez Slah', 'Pizza House', 'Café Central', 'Dar Zarrouk', 'McDonald\'s'],
    Transport: ['Taxi', 'Louage', 'STEG Carburant', 'Ola Energy', 'Bus'],
    Tobacco: ['Tabac El Manar', 'Hanout'],
    Groceries: ['Carrefour', 'Monoprix', 'Aziza', 'Hanout Ali'],
    Bills: ['STEG', 'SONEDE', 'Ooredoo', 'Orange', 'Topnet'],
    Shopping: ['Zara', 'Decathlon', 'Mytek', 'Foire'],
    Health: ['Pharmacie Centrale', 'Clinique Les Oliviers', 'Dr Bouaziz'],
    Entertainment: ['Cinéma Pathé', 'Bardo Museum', 'Bowling'],
    Personal: ['Coiffeur Nabil', 'Sephora'],
    Subscriptions: ['Netflix', 'Spotify', 'iCloud'],
    Car: ['Vidange Auto', 'Garage Tunis', 'Pneu Express'],
    House: ['Loyer', 'Tunisie Meubles'],
    Other: ['Divers']
  };

  const payments = ['CASH', 'CARD', 'CARD', 'CASH', 'CARD', 'CASH', 'OTHER'];
  const cardPool = ['card_biat_visa', 'card_biat_mc', 'card_ubci_visa', 'card_attijari_mc'];

  let seed = 42;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  const transactions = [];
  let counter = 0;

  for (let m = 5; m >= 0; m--) {
    const monthDate = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const monthIso = ym(monthDate);
    const isCurrent = m === 0;
    const maxDay = isCurrent ? today.getDate() : 28;

    // Salary on the 28th (or 1st of current month if early)
    const salaryAmount = 1650 + Math.round(rnd() * 200);
    transactions.push(mkTx({
      date: monthIso + '-28', type: 'INCOME', amount: salaryAmount,
      category_id: 'cat_salary', category_name: 'Salary', description: 'Salaire mensuel',
      merchant: 'Employeur', payment_method: 'BANK_TRANSFER',
      account_id: 'acc_courant', account_name: 'Compte courant', source: 'salary'
    }));

    // A few income from people
    if (rnd() > 0.45) {
      const p = pick([people[0], people[1], people[2]]);
      transactions.push(mkTx({
        date: monthIso + '-' + String(Math.max(1, Math.floor(rnd() * maxDay))).padStart(2, '0'),
        type: 'INCOME', amount: 80 + Math.round(rnd() * 420),
        category_id: 'cat_other_income', category_name: 'Other Income',
        description: 'Argent reçu de ' + p.name, person_id: p.person_id, person_name: p.name,
        payment_method: 'CASH', account_id: 'acc_cash', account_name: 'Cash', source: 'person'
      }));
    }

    // Transfer to savings
    transactions.push(mkTx({
      date: monthIso + '-05', type: 'TRANSFER', amount: 300,
      description: 'Virement vers épargne', merchant: '',
      payment_method: 'BANK_TRANSFER', account_id: 'acc_courant', account_name: 'Compte courant',
      to_account_id: 'acc_epargne', to_account_name: 'Compte épargne'
    }));

    // Withdrawal
    if (rnd() > 0.3) {
      transactions.push(mkTx({
        date: monthIso + '-' + String(Math.max(1, Math.floor(rnd() * maxDay))).padStart(2, '0'),
        type: 'WITHDRAWAL', amount: 200 + Math.round(rnd() * 300) ,
        description: 'Retrait DAB', payment_method: 'CASH',
        account_id: 'acc_courant', account_name: 'Compte courant'
      }));
    }

    // Expenses across the month
    const expenseCats = categories.filter(c => c.type === 'EXPENSE' && c.category_id !== 'cat_other_expense');
    const count = isCurrent ? 22 : 34;
    for (let i = 0; i < count; i++) {
      const cat = pick(expenseCats);
      const day = Math.max(1, Math.floor(rnd() * maxDay));
      const pm = pick(payments);
      const cardId = pm === 'CARD' ? pick(cardPool) : null;
      const card = cardId ? cards.find(c => c.card_id === cardId) : null;
      let accountId = 'acc_cash', accountName = 'Cash';
      if (card) {
        accountId = card.linked_account_id;
        accountName = accounts.find(a => a.account_id === accountId).account_name;
      } else if (pm === 'BANK_TRANSFER' || rnd() > 0.55) {
        accountId = 'acc_courant'; accountName = 'Compte courant';
      }
      const base = { Food: 18, Transport: 12, Tobacco: 6, Groceries: 45, Bills: 90, Shopping: 70, Health: 35, Entertainment: 40, Personal: 30, Subscriptions: 45, Car: 120, House: 400, Other: 25 }[cat.category_name] || 20;
      const amount = Math.round((base * (0.4 + rnd() * 1.8)) * 10) / 10;
      const merchant = pick(merchants[cat.category_name] || ['Divers']);
      transactions.push(mkTx({
        date: monthIso + '-' + String(day).padStart(2, '0'),
        type: 'EXPENSE', amount,
        category_id: cat.category_id, category_name: cat.category_name,
        subcategory: cat.category_name === 'Food' ? pick(['Restaurant', 'Café', 'Fast food']) : '',
        description: merchant, merchant,
        payment_method: pm === 'OTHER' ? 'OTHER' : pm,
        card_id: card ? card.card_id : '', card_name: card ? card.card_name : '',
        account_id: accountId, account_name: accountName
      }));
    }
  }

  // One pending image transaction (to exercise the confirmation views)
  transactions.push(mkTx({
    date: iso(today), type: 'EXPENSE', amount: 72.5,
    category_id: 'cat_food', category_name: 'Food', subcategory: 'Restaurant',
    description: 'Restaurant X', merchant: 'Restaurant X',
    payment_method: 'CARD', card_id: 'card_biat_visa', card_name: 'BIAT Visa',
    account_id: 'acc_biat_c', account_name: 'BIAT Compte courant',
    status: 'PENDING', input_mode: 'IMAGE', receipt_no: 'REC-00123',
    receipt_url: '', receipt_filename: 'receipt_demo.jpg', confidence: 0.88
  }));

  /* ---- Normalisation des soldes ----
     On calcule le solde initial de chaque compte pour que la démo se
     termine sur des soldes réalistes et positifs, quelles que soient
     les valeurs aléatoires générées ci-dessus. */
  const TARGETS = {
    acc_cash: 620,
    acc_courant: 2450,
    acc_epargne: 5200,
    acc_biat_c: 1830,
    acc_biat_e: 2100
  };

  const delta = {};
  accounts.forEach(a => { delta[a.account_id] = 0; });
  transactions.forEach(t => {
    if (t.status !== 'SAVED') return;
    const amt = Number(t.amount);
    if (t.type === 'EXPENSE' && delta[t.account_id] != null) delta[t.account_id] -= amt;
    if (t.type === 'INCOME' && delta[t.account_id] != null) delta[t.account_id] += amt;
    if (t.type === 'WITHDRAWAL') {
      if (delta[t.account_id] != null) delta[t.account_id] -= amt;
      delta.acc_cash += amt;
    }
    if (t.type === 'TRANSFER') {
      if (delta[t.account_id] != null) delta[t.account_id] -= amt;
      if (delta[t.to_account_id] != null) delta[t.to_account_id] += amt;
    }
  });
  accounts.forEach(a => {
    const target = TARGETS[a.account_id];
    if (target == null) return;
    a.initial_balance = Math.round((target - delta[a.account_id]) * 1000) / 1000;
  });

  function mkTx(o) {
    counter++;
    const type = o.type || 'EXPENSE';
    return Object.assign({
      transaction_id: 'txn_demo_' + String(counter).padStart(4, '0'),
      date: o.date,
      created_at: new Date(o.date + 'T10:00:00Z').toISOString(),
      type,
      amount: o.amount,
      currency: 'TND',
      category_id: o.category_id || '',
      category_name: o.category_name || '',
      subcategory: o.subcategory || '',
      description: o.description || '',
      merchant: o.merchant || '',
      payment_method: o.payment_method || '',
      card_id: o.card_id || '',
      card_name: o.card_name || '',
      account_id: o.account_id || '',
      account_name: o.account_name || '',
      to_account_id: o.to_account_id || '',
      to_account_name: o.to_account_name || '',
      person_id: o.person_id || '',
      person_name: o.person_name || '',
      source: o.source || '',
      receipt_url: o.receipt_url || '',
      receipt_filename: o.receipt_filename || '',
      receipt_no: o.receipt_no || '',
      telegram_message_id: '',
      duplicate_check: '',
      confidence: o.confidence == null ? 0.95 : o.confidence,
      status: o.status || 'SAVED',
      input_mode: o.input_mode || 'TEXT',
      raw_input: o.description || '',
      error_note: ''
    }, {});
  }

  window.PF_MOCK = { transactions, accounts, cards, categories, people };
})();
