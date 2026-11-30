/* ============================================================
   CHART HELPERS — Chart.js wrappers + palette
   ============================================================ */

(function () {
  const C = {
    brand: '#1f6feb',
    green: '#12875c',
    red: '#d4373f',
    amber: '#b07500',
    violet: '#7a4ddb',
    teal: '#0f766e',
    slate: '#64748b',
    grid: '#eef2f7',
    text: '#8b98a9'
  };

  const PALETTE = [
    '#1f6feb', '#12875c', '#d4373f', '#b07500', '#7a4ddb',
    '#0f766e', '#c2410c', '#4f46e5', '#0891b2', '#65a30d',
    '#be185d', '#475569', '#a16207', '#7c3aed'
  ];

  if (window.Chart) {
    Chart.defaults.font.family = "'Inter', -apple-system, sans-serif";
    Chart.defaults.font.size = 11.5;
    Chart.defaults.color = C.text;
    Chart.defaults.plugins.legend.labels.boxWidth = 9;
    Chart.defaults.plugins.legend.labels.boxHeight = 9;
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.padding = 14;
    Chart.defaults.plugins.tooltip.backgroundColor = '#16233a';
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.plugins.tooltip.titleFont = { weight: '600', size: 12 };
    Chart.defaults.maintainAspectRatio = false;
  }

  const registry = {};

  /** Crée (ou remplace) un graphique dans un canvas */
  function render(canvasId, config) {
    const el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    if (registry[canvasId]) {
      registry[canvasId].destroy();
      delete registry[canvasId];
    }
    registry[canvasId] = new Chart(el, config);
  }

  /** Détruit un graphique existant (utile avant d'afficher un état vide) */
  function destroy(canvasId) {
    if (registry[canvasId]) {
      registry[canvasId].destroy();
      delete registry[canvasId];
    }
  }

  /**
   * Format monétaire sans ambiguïté : espace pour les milliers,
   * point pour les décimales (le dinar a 3 décimales = millimes).
   *   1234.5  -> "1 234.500 TND"
   *   25      -> "25 TND"
   */
  function fmtMoney(v, opts) {
    opts = opts || {};
    const n = Number(v || 0);
    const safe = isFinite(n) ? n : 0;
    const hasDecimals = Math.round(safe * 1000) % 1000 !== 0;
    const decimals = opts.forceDecimals ? 3 : (hasDecimals ? (Math.round(safe * 100) % 10 === 0 ? 2 : 3) : 0);

    const neg = safe < 0;
    const parts = Math.abs(safe).toFixed(decimals).split('.');
    const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const out = intPart + (parts[1] ? '.' + parts[1] : '');
    return (neg ? '−' : '') + out + (opts.noCurrency ? '' : ' TND');
  }

  /** Montant compact pour les axes (1 200 -> "1,2k") */
  function fmtAxis(v) {
    const n = Number(v || 0);
    if (Math.abs(n) >= 1000) {
      return (Math.round(n / 100) / 10).toString().replace('.', ',') + 'k';
    }
    return String(Math.round(n));
  }

  const axisMoney = {
    ticks: { callback: (v) => fmtAxis(v) },
    grid: { color: C.grid },
    border: { display: false }
  };

  const axisPlain = {
    grid: { display: false },
    border: { display: false }
  };

  /* ---------- Barres horizontales (top N) ---------- */
  function hbar(canvasId, labels, values, color, opts) {
    opts = opts || {};
    render(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: color || C.brand,
          borderRadius: 6,
          barThickness: opts.thin ? 12 : 16
        }]
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => fmtMoney(c.raw) } }
        },
        scales: {
          x: Object.assign({}, axisMoney, { beginAtZero: true }),
          y: Object.assign({}, axisPlain, { ticks: { autoSkip: false } })
        },
        maintainAspectRatio: false
      }
    });
  }

  /* ---------- Camembert / donut ---------- */
  function donut(canvasId, labels, values, opts) {
    opts = opts || {};
    render(canvasId, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: PALETTE,
          borderWidth: 2,
          borderColor: '#fff',
          hoverOffset: 6
        }]
      },
      options: {
        cutout: opts.cutout || '62%',
        plugins: {
          legend: { position: opts.legend || 'right' },
          tooltip: {
            callbacks: {
              label: (c) => {
                const total = c.dataset.data.reduce((s, v) => s + Number(v), 0) || 1;
                const pct = Math.round((Number(c.raw) / total) * 100);
                return ' ' + fmtMoney(c.raw) + '  (' + pct + '%)';
              }
            }
          }
        },
        maintainAspectRatio: false
      }
    });
  }

  /* ---------- Barres groupées revenus vs dépenses ---------- */
  function flow(canvasId, labels, income, expense) {
    render(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Revenus', data: income, backgroundColor: C.green, borderRadius: 5, barPercentage: 0.7 },
          { label: 'Dépenses', data: expense, backgroundColor: C.red, borderRadius: 5, barPercentage: 0.7 }
        ]
      },
      options: {
        plugins: {
          legend: { position: 'top', align: 'end' },
          tooltip: { callbacks: { label: (c) => c.dataset.label + ': ' + fmtMoney(c.raw) } }
        },
        scales: {
          x: axisPlain,
          y: Object.assign({}, axisMoney, { beginAtZero: true })
        },
        maintainAspectRatio: false
      }
    });
  }

  /* ---------- Courbe (tendance) ---------- */
  function line(canvasId, labels, values) {
    render(canvasId, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data: values,
          borderColor: C.red,
          backgroundColor: 'rgba(212,55,63,.08)',
          fill: true,
          tension: 0.34,
          borderWidth: 2.5,
          pointRadius: 3,
          pointBackgroundColor: '#fff',
          pointBorderColor: C.red,
          pointBorderWidth: 2
        }]
      },
      options: {
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => fmtMoney(c.raw) } }
        },
        scales: {
          x: axisPlain,
          y: Object.assign({}, axisMoney, { beginAtZero: true })
        },
        maintainAspectRatio: false
      }
    });
  }

  window.PF = window.PF || {};
  window.PF.charts = { render, destroy, hbar, donut, flow, line, fmtMoney, fmtAxis, PALETTE, COLORS: C };
})();
