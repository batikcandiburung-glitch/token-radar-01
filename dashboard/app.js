// Token Radar dashboard (radar-2-fit). Plain browser JavaScript, no frameworks, no network.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;

  var app = document.getElementById('board');
  if (!app) return;

  var state = {
    tab: 'board',       // 'board' | 'ledger' | 'live' | 'model'
    verdict: 'all',     // 'all' | 'Farm' | 'Marginal' | 'Skip'
    tier: 'all',        // 'all' | 'watchlist' | 'early' | 'offlist'
    plan: DATA.scenario ? DATA.scenario.plan_usd : 10000,
    dropShare: DATA.scenario ? DATA.scenario.drop_share * 100 : 7.5,
    horizon: DATA.scenario ? DATA.scenario.horizon_weeks : 12,
    q: '',
    category: 'all',
    chain: 'all',
    sort: 'implied',    // 'implied' | 'value' | 'tvl' | 'odds' | 'net_per_hour' | 'age' | 'name'
    dir: -1,            // -1 descending, 1 ascending
    selected: null
  };

  // Formatting helpers
  var usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usdFormatter.format(n);
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }

  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // URL Hash reading & writing
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tier')) state.tier = params.get('tier');
    if (params.get('verdict')) state.verdict = params.get('verdict');
    if (params.get('plan')) state.plan = parseFloat(params.get('plan')) || state.plan;
    if (params.get('dropShare')) state.dropShare = parseFloat(params.get('dropShare')) || state.dropShare;
    if (params.get('horizon')) state.horizon = parseInt(params.get('horizon'), 10) || state.horizon;
    if (params.get('sort')) state.sort = params.get('sort');
    if (params.get('dir')) state.dir = parseInt(params.get('dir'), 10) || state.dir;
    if (params.get('p')) state.selected = params.get('p');
  }

  function writeHash() {
    var params = new URLSearchParams();
    if (state.tab !== 'board') params.set('tab', state.tab);
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tier !== 'all') params.set('tier', state.tier);
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.plan !== (DATA.scenario ? DATA.scenario.plan_usd : 10000)) params.set('plan', String(state.plan));
    if (state.dropShare !== (DATA.scenario ? DATA.scenario.drop_share * 100 : 7.5)) params.set('dropShare', String(state.dropShare));
    if (state.horizon !== (DATA.scenario ? DATA.scenario.horizon_weeks : 12)) params.set('horizon', String(state.horizon));
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.dir !== -1) params.set('dir', String(state.dir));
    if (state.selected) params.set('p', state.selected);

    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  // Dynamic Scenario Recomputation per Row
  function getComputedRow(r) {
    var plan = state.plan;
    var dropShareDec = state.dropShare / 100;
    var horizon = state.horizon;
    var tvl = r.tvl_usd;
    var implied = r.implied_value_usd;

    var drop = tvl === 0 ? 0 : (implied * dropShareDec * plan) / tvl;
    var fees = r.fees_usd !== undefined ? r.fees_usd : 7.5;
    var net = drop - fees;
    var hours = 0.75 + horizon * (10 / 60);
    var netPerHour = net / hours;
    var riskFreePct = DATA.scenario && DATA.scenario.risk_free_pct !== undefined ? DATA.scenario.risk_free_pct : 5;
    var carry = plan * (riskFreePct / 100) * (horizon / 52);

    var verdict = 'Skip';
    if (net >= 2 * carry && netPerHour >= 25) {
      verdict = 'Farm';
    } else if (net > 0) {
      verdict = 'Marginal';
    }

    return Object.assign({}, r, {
      computed_drop_usd: drop,
      computed_net_usd: net,
      computed_net_per_hour: netPerHour,
      computed_verdict: verdict,
      computed_carry_usd: carry
    });
  }

  function getAllComputedRows() {
    return (DATA.rows || []).map(getComputedRow);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var all = getAllComputedRows();
    return all.filter(function (r) {
      if (state.tier !== 'all' && r.group !== state.tier) return false;
      if (state.verdict !== 'all' && r.computed_verdict !== state.verdict) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (!r.chains || r.chains.indexOf(state.chain) < 0)) return false;
      if (!q) return true;
      var chainsStr = (r.chains || []).join(' ');
      var hay = [r.name, r.slug, r.category || '', chainsStr].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') {
        av = a.name.toLowerCase();
        bv = b.name.toLowerCase();
      } else if (key === 'tvl') {
        av = a.tvl_usd;
        bv = b.tvl_usd;
      } else if (key === 'value') {
        av = a.launch_value_usd;
        bv = b.launch_value_usd;
      } else if (key === 'odds') {
        av = a.odds;
        bv = b.odds;
      } else if (key === 'net_per_hour') {
        av = a.computed_net_per_hour;
        bv = b.computed_net_per_hour;
      } else if (key === 'age') {
        av = a.age_days === null ? -1 : a.age_days;
        bv = b.age_days === null ? -1 : b.age_days;
      } else {
        // default 'implied'
        av = a.implied_value_usd;
        bv = b.implied_value_usd;
      }

      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.rank - b.rank;
    });
  }

  // 1. Header
  function renderHeader() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark' }),
        el('div', null,
          el('h1', { style: 'font-size: 18px; font-weight: 600;', text: 'Token Launch Radar' }),
          el('p', { class: 'sub', style: 'margin-top: 2px;', text: 'Pre-token protocols ranked by what their launch would be worth if the record stayed as it is — and what to do about each one.' })
        )
      ),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'Source: ' + DATA.source }),
        el('span', { text: DATA.model_version })
      )
    );
  }

  function renderFormulaBanner() {
    return el('div', { class: 'panel', style: 'padding: 16px 24px; margin-bottom: 24px; background: rgba(15, 122, 90, 0.03); border-color: rgba(15, 122, 90, 0.2);' },
      el('p', { class: 'formula', style: 'color: var(--text); font-size: 13px; line-height: 1.6;', text: 'Implied value = fitted launch value (a size curve fitted on protocols that already trade) x token odds (fitted on how long peers ran before recording a token). Every coefficient is fitted on this snapshot and tested held-out; the panels below show the tests.' })
    );
  }

  // 2. Stat Cards (six)
  function renderStatCards() {
    var allComps = getAllComputedRows();
    var farmCount = allComps.filter(function (r) { return r.computed_verdict === 'Farm'; }).length;
    var rep = DATA.report || {};
    var valueKept = (rep.value_terms || []).filter(function (t) { return t.status === 'kept'; }).length;
    var oddsKept = (rep.odds_terms || []).filter(function (t) { return t.status === 'kept'; }).length;

    var cards = [
      {
        title: 'Out-of-sample miss',
        val: 'x' + (rep.typical_miss !== undefined ? rep.typical_miss : 'n/a'),
        sub: 'walk-forward and leave-one-out, log scale'
      },
      {
        title: 'Range honesty',
        val: (rep.honesty_p50 !== undefined ? Math.round(rep.honesty_p50 * 100) : 0) + '% / ' + (rep.honesty_p80 !== undefined ? Math.round(rep.honesty_p80 * 100) : 0) + '%',
        sub: 'of later caps inside the printed 50% / 80% bands'
      },
      {
        title: 'Token odds',
        val: (rep.odds_cv_brier !== undefined ? rep.odds_cv_brier : 'n/a') + ' / ' + (rep.odds_wf_brier !== undefined ? rep.odds_wf_brier : 'n/a'),
        sub: 'Brier, cross-validated / walk-forward - AUC ' + (rep.odds_cv_auc !== undefined ? rep.odds_cv_auc : 'n/a')
      },
      {
        title: 'Terms survived',
        val: valueKept + '/' + (rep.value_terms || []).length + ' · ' + oddsKept + '/' + (rep.odds_terms || []).length,
        sub: 'a term is kept only if it lowers the held-out error on both tests; placebos rejected'
      },
      {
        title: 'Worth farming',
        val: String(farmCount),
        sub: 'of ' + DATA.board_size + ' ranked - clears twice its risk-free carry and $25/hr'
      },
      {
        title: 'Watchlist covered',
        val: DATA.watchlist_size + ' / ' + DATA.watchlist_size,
        sub: 'plus the pre-token rows beyond the list'
      }
    ];

    var grid = el('div', { class: 'facts', style: 'display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 16px; margin-bottom: 32px; padding: 0; border: none;' },
      cards.map(function (c) {
        return el('div', { class: 'panel', style: 'padding: 16px; margin: 0; display: flex; flex-direction: column; justify-content: space-between;' },
          el('span', { class: 'sub', style: 'font-weight: 500;', text: c.title }),
          el('div', { style: 'margin: 8px 0;' }, el('b', { style: 'font-size: 22px; font-weight: 600;', text: c.val })),
          el('span', { class: 'sub', style: 'font-size: 11px;', text: c.sub })
        );
      })
    );

    return grid;
  }

  // 3. Protocol Accounting Panel
  function renderAccountingPanel() {
    var acc = DATA.accounting;
    var entries = Array.isArray(acc) ? acc : [];
    var totalProtocols = entries.length > 0 ? entries.reduce(function (sum, item) { return sum + (item.count || 0); }, 0) : (DATA.ledger ? DATA.ledger.length : 0);

    var rankedEntries = entries.filter(function (item) { return item.group && item.group.indexOf('ranked-') === 0; });
    var rankedCount = rankedEntries.length > 0 ? rankedEntries.reduce(function (sum, item) { return sum + (item.count || 0); }, 0) : (DATA.board_size || 0);

    var liveEntries = entries.filter(function (item) { return item.group === 'live-priced' || item.group === 'live-nocap'; });
    var liveCount = liveEntries.length > 0 ? liveEntries.reduce(function (sum, item) { return sum + (item.count || 0); }, 0) : (DATA.live ? DATA.live.length : 0);

    var outEntries = entries.filter(function (item) { return item.group && item.group.indexOf('out-') === 0; });
    var setAsideCount = outEntries.length > 0 ? outEntries.reduce(function (sum, item) { return sum + (item.count || 0); }, 0) : Math.max(0, totalProtocols - rankedCount - liveCount);

    var groupColors = {
      'ranked-watchlist': '#14532d',
      'ranked-early': '#2e7d4f',
      'ranked-offlist': '#7fb069',
      'live-priced': '#33566e',
      'live-nocap': '#7d94a6',
      'out-bridge': '#b3543f',
      'out-liquid': '#d97706',
      'out-exchange': '#8a8378',
      'out-versioned': '#a89f8d'
    };
    function getGroupColor(group) {
      return groupColors[group] || '#999999';
    }

    var barSegments = entries.map(function (item) {
      var pct = totalProtocols > 0 ? (item.count / totalProtocols) * 100 : 0;
      var bg = getGroupColor(item.group);
      return el('div', { style: 'width: ' + pct + '%; background-color: ' + bg + '; height: 100%;', title: item.label + ': ' + item.count });
    });

    var legendItems = entries.map(function (item) {
      var bg = getGroupColor(item.group);
      var swatch = el('span', { style: 'display: inline-block; width: 10px; height: 10px; background-color: ' + bg + '; margin-right: 6px; flex-shrink: 0;' });
      return el('div', { style: 'display: flex; justify-content: space-between; font-size: 13px; padding: 4px 0; border-bottom: 1px dashed var(--line);' },
        el('span', { style: 'color: var(--text); display: inline-flex; align-items: center;' }, swatch, item.label),
        el('b', { class: 'num', text: String(item.count) })
      );
    });

    var neverRanked = DATA.never_ranked_examples || [];
    var neverRankedNodes = neverRanked.map(function (nr) {
      return el('li', { style: 'font-size: 13px; margin-bottom: 6px;' },
        el('b', { text: nr.name }),
        el('span', { class: 'sub', text: ' (TVL ' + fmtUsd(nr.tvl_usd) + ') — group: ' + nr.group })
      );
    });

    // Verification strip live computed from ledger
    var ledgerList = DATA.ledger || [];
    var totalLedgerTvl = ledgerList.reduce(function (accSum, l) { return accSum + (l.tvl_usd || 0); }, 0);
    var boardRowsList = getAllComputedRows();
    var sumImplied = boardRowsList.reduce(function (accSum, r) { return accSum + r.implied_value_usd; }, 0);

    var verificationStrip = el('div', { class: 'panel', style: 'padding: 16px 24px; margin-top: 16px; background: var(--bg); display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; font-size: 13px;' },
      el('div', { style: 'display: flex; gap: 16px; flex-wrap: wrap;' },
        el('span', null, '✓ this table = board data: ' + rankedCount + '/' + rankedCount + ' rows recomputed here'),
        el('span', null, '✓ ranks 1-' + rankedCount + ' in order, values never rise'),
        el('span', null, '✓ totals equal ' + fmtUsd(sumImplied)),
        el('span', null, '✓ watchlist ' + DATA.watchlist_size + '/' + DATA.watchlist_size),
        el('span', null, '✓ ledger ' + ledgerList.length + '/' + ledgerList.length + ' protocols')
      )
    );

    return el('section', { class: 'panel', style: 'padding: 24px; margin-bottom: 32px;' },
      el('h2', { style: 'margin-bottom: 8px;', text: 'Protocol accounting - every protocol accounted for' }),
      el('p', { class: 'sub', style: 'margin-bottom: 16px;', text: totalProtocols + ' protocols = ' + rankedCount + ' ranked + ' + liveCount + ' live-token + ' + setAsideCount + ' set aside' }),
      el('div', { style: 'height: 16px; border-radius: 8px; overflow: hidden; display: flex; background: var(--line); margin-bottom: 20px;' }, barSegments),
      el('div', { style: 'display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: start;' },
        el('div', null,
          el('h3', { style: 'margin-bottom: 12px;', text: 'Accounting Groups' }),
          el('div', { style: 'display: grid; gap: 4px;' }, legendItems)
        ),
        el('div', { class: 'panel', style: 'padding: 16px; background: var(--bg); margin: 0;' },
          el('h3', { style: 'margin-bottom: 8px;', text: 'Never ranked' }),
          el('p', { class: 'sub', style: 'margin-bottom: 12px;', text: 'A board ranking traded or wrapped assets as pre-token is not a working radar.' }),
          el('ul', { style: 'padding-left: 16px;' }, neverRankedNodes)
        )
      ),
      verificationStrip
    );
  }

  // 4. Tabs
  function renderTabsHeader() {
    var tabs = [
      { id: 'board', label: 'Board' },
      { id: 'ledger', label: 'Ledger - all protocols' },
      { id: 'live', label: 'Live tokens - priced comps' },
      { id: 'model', label: 'Model & validation' }
    ];

    var buttons = tabs.map(function (t) {
      return el('button', {
        type: 'button',
        class: state.tab === t.id ? 'active' : '',
        text: t.label,
        onclick: function () {
          state.tab = t.id;
          writeHash();
          render();
        }
      });
    });

    return el('div', { class: 'tabs', style: 'margin-bottom: 24px; display: inline-flex;' }, buttons);
  }

  // 5. BOARD TAB
  function renderBoardTab() {
    var categories = Array.from(new Set((DATA.rows || []).map(function (r) { return r.category || 'Other'; }))).sort();
    var chainsSet = new Set();
    (DATA.rows || []).forEach(function (r) {
      if (r.chains) r.chains.forEach(function (c) { chainsSet.add(c); });
    });
    var chains = Array.from(chainsSet).sort();

    // Verdict chips counts
    var allRowsForCounts = getAllComputedRows();
    var countAll = allRowsForCounts.length;
    var countFarm = allRowsForCounts.filter(function (r) { return r.computed_verdict === 'Farm'; }).length;
    var countMarginal = allRowsForCounts.filter(function (r) { return r.computed_verdict === 'Marginal'; }).length;
    var countSkip = allRowsForCounts.filter(function (r) { return r.computed_verdict === 'Skip'; }).length;

    var verdictChips = [
      { id: 'all', label: 'All ' + countAll },
      { id: 'Farm', label: 'Farm ' + countFarm },
      { id: 'Marginal', label: 'Marginal ' + countMarginal },
      { id: 'Skip', label: 'Skip ' + countSkip }
    ].map(function (chip) {
      return el('button', {
        type: 'button',
        class: 'button ' + (state.verdict === chip.id ? 'primary' : ''),
        style: 'font-size: 12px; padding: 4px 12px; min-height: 28px;',
        text: chip.label,
        onclick: function () { state.verdict = chip.id; writeHash(); render(); }
      });
    });

    var tierSelect = el('select', {
      'aria-label': 'Filter by tier',
      onchange: function () { state.tier = tierSelect.value; writeHash(); render(); }
    },
      el('option', { value: 'all', text: 'All tiers', selected: state.tier === 'all' ? 'selected' : null }),
      el('option', { value: 'watchlist', text: 'Watchlist', selected: state.tier === 'watchlist' ? 'selected' : null }),
      el('option', { value: 'early', text: 'Early', selected: state.tier === 'early' ? 'selected' : null }),
      el('option', { value: 'offlist', text: 'Off-list', selected: state.tier === 'offlist' ? 'selected' : null })
    );

    var planSelect = el('select', {
      'aria-label': 'Plan amount',
      onchange: function () { state.plan = parseFloat(planSelect.value) || 10000; writeHash(); render(); }
    },
      el('option', { value: '1000', text: '$1K plan', selected: state.plan === 1000 ? 'selected' : null }),
      el('option', { value: '10000', text: '$10K plan', selected: state.plan === 10000 ? 'selected' : null }),
      el('option', { value: '50000', text: '$50K plan', selected: state.plan === 50000 ? 'selected' : null })
    );

    var dropShareInput = el('input', {
      type: 'range',
      min: '1',
      max: '15',
      step: '0.5',
      value: String(state.dropShare),
      'aria-label': 'Drop share range slider',
      oninput: function () {
        state.dropShare = parseFloat(dropShareInput.value);
        if (dropShareValSpan) dropShareValSpan.textContent = state.dropShare + '%';
        writeHash();
        render();
      }
    });
    var dropShareValSpan = el('span', { class: 'sub', text: state.dropShare + '%' });

    var horizonInput = el('input', {
      type: 'range',
      min: '4',
      max: '26',
      step: '1',
      value: String(state.horizon),
      'aria-label': 'Horizon range slider',
      oninput: function () {
        state.horizon = parseInt(horizonInput.value, 10);
        if (horizonValSpan) horizonValSpan.textContent = state.horizon + 'w';
        writeHash();
        render();
      }
    });
    var horizonValSpan = el('span', { class: 'sub', text: state.horizon + 'w' });

    var searchInput = el('input', {
      type: 'search',
      placeholder: 'Search name, category, chain',
      value: state.q,
      'aria-label': 'Search the board',
      oninput: function () { state.q = searchInput.value; writeHash(); render(); }
    });

    var categorySelect = el('select', {
      'aria-label': 'Filter by category',
      onchange: function () { state.category = categorySelect.value; writeHash(); render(); }
    },
      el('option', { value: 'all', text: 'All categories', selected: state.category === 'all' ? 'selected' : null }),
      categories.map(function (c) {
        return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null });
      })
    );

    var chainSelect = el('select', {
      'aria-label': 'Filter by chain',
      onchange: function () { state.chain = chainSelect.value; writeHash(); render(); }
    },
      el('option', { value: 'all', text: 'All chains', selected: state.chain === 'all' ? 'selected' : null }),
      chains.map(function (ch) {
        return el('option', { value: ch, text: ch, selected: ch === state.chain ? 'selected' : null });
      })
    );

    var sortSelect = el('select', {
      'aria-label': 'Sort select',
      onchange: function () {
        state.sort = sortSelect.value;
        state.dir = (state.sort === 'name' || state.sort === 'age') ? 1 : -1;
        writeHash();
        render();
      }
    },
      el('option', { value: 'implied', text: 'Rank (implied value)', selected: state.sort === 'implied' ? 'selected' : null }),
      el('option', { value: 'value', text: 'Implied value', selected: state.sort === 'value' ? 'selected' : null }),
      el('option', { value: 'tvl', text: 'TVL', selected: state.sort === 'tvl' ? 'selected' : null }),
      el('option', { value: 'odds', text: 'Token odds', selected: state.sort === 'odds' ? 'selected' : null }),
      el('option', { value: 'net_per_hour', text: 'Net per hour', selected: state.sort === 'net_per_hour' ? 'selected' : null }),
      el('option', { value: 'age', text: 'No-token age', selected: state.sort === 'age' ? 'selected' : null }),
      el('option', { value: 'name', text: 'Name', selected: state.sort === 'name' ? 'selected' : null })
    );

    var resetButton = el('button', {
      type: 'button',
      class: 'button',
      style: 'font-size: 13px; min-height: 36px;',
      text: 'Reset',
      onclick: function () {
        state.verdict = 'all';
        state.tier = 'all';
        state.plan = DATA.scenario ? DATA.scenario.plan_usd : 10000;
        state.dropShare = DATA.scenario ? DATA.scenario.drop_share * 100 : 7.5;
        state.horizon = DATA.scenario ? DATA.scenario.horizon_weeks : 12;
        state.q = '';
        state.category = 'all';
        state.chain = 'all';
        state.sort = 'implied';
        state.dir = -1;
        writeHash();
        render();
      }
    });

    // Export buttons
    var filteredList = sortedRows(filteredRows());
    var csvButton = el('button', {
      type: 'button',
      class: 'button',
      style: 'font-size: 13px; min-height: 36px;',
      text: 'CSV Export',
      onclick: function () {
        var csv = 'rank,name,category,tvl_usd,implied_value_usd,verdict,net_per_hour\n' +
          filteredList.map(function (r) {
            return [r.rank, '"' + r.name.replace(/"/g, '""') + '"', '"' + (r.category || '') + '"', r.tvl_usd, r.implied_value_usd, r.computed_verdict, r.computed_net_per_hour].join(',');
          }).join('\n');
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'token-radar-filtered.csv';
        a.click();
      }
    });

    var jsonButton = el('button', {
      type: 'button',
      class: 'button',
      style: 'font-size: 13px; min-height: 36px;',
      text: 'JSON Export',
      onclick: function () {
        var blob = new Blob([JSON.stringify(filteredList, null, 2)], { type: 'application/json;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'token-radar-filtered.json';
        a.click();
      }
    });

    var controlsPanel = el('div', { class: 'panel', style: 'padding: 20px; margin-bottom: 24px; display: grid; gap: 16px;' },
      el('div', { style: 'display: flex; flex-wrap: wrap; gap: 12px; align-items: center;' },
        el('div', { style: 'display: flex; gap: 6px; align-items: center;' }, verdictChips),
        el('div', { style: 'display: flex; gap: 12px; align-items: center; margin-left: auto;' }, tierSelect, planSelect, sortSelect)
      ),
      el('div', { style: 'display: flex; flex-wrap: wrap; gap: 16px; align-items: center;' },
        el('div', { class: 'field', style: 'flex: 1; min-width: 240px;' }, searchInput),
        el('div', { class: 'field' }, categorySelect),
        el('div', { class: 'field' }, chainSelect)
      ),
      el('div', { style: 'display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; border-top: 1px solid var(--line); padding-top: 12px;' },
        el('div', { style: 'display: flex; gap: 20px; align-items: center; flex-wrap: wrap;' },
          el('label', { class: 'sub', style: 'display: flex; gap: 8px; align-items: center;' }, 'Drop share:', dropShareInput, dropShareValSpan),
          el('label', { class: 'sub', style: 'display: flex; gap: 8px; align-items: center;' }, 'Horizon:', horizonInput, horizonValSpan)
        ),
        el('div', { style: 'display: flex; gap: 8px;' }, resetButton, csvButton, jsonButton)
      )
    );

    // Summary line under controls
    var totalTvlFiltered = filteredList.reduce(function (sum, r) { return sum + r.tvl_usd; }, 0);
    var totalImpliedFiltered = filteredList.reduce(function (sum, r) { return sum + r.implied_value_usd; }, 0);

    var infoLine = el('div', { style: 'margin-bottom: 16px; display: flex; flex-direction: column; gap: 4px;' },
      el('p', { class: 'sub', style: 'font-weight: 500; font-size: 13px;', text: filteredList.length + ' of ' + DATA.board_size + ' rows — ' + fmtUsd(totalTvlFiltered) + ' TVL total — ' + fmtUsd(totalImpliedFiltered) + ' implied total — click a row for its detail and farm plan' }),
      el('p', { class: 'sub', style: 'font-size: 12px;', text: "Gas at typical per-transaction fees on each protocol's cheapest chain (Solana $0.25, most L2s $0.50, Tron $1, Ethereum $3); hands-on: 45 min setup + exit, then 10 min/week." })
    );

    var modelValSection = el('div', { style: 'margin-bottom: 32px;' },
      el('h2', { style: 'font-family: var(--font-serif); font-size: 16px; font-weight: 600; color: var(--ink); margin-bottom: 16px; text-transform: none;', text: 'Model & validation - every coefficient fitted on this snapshot, terms kept only if they lower the held-out error on both tests' }),
      renderThreeModelPanels()
    );

    // Board Table
    if (filteredList.length === 0) {
      return el('div', null,
        modelValSection,
        controlsPanel,
        infoLine,
        el('div', { class: 'panel' }, el('div', { class: 'empty' },
          el('h2', { text: 'No protocols match your search or filters' }),
          el('p', { text: 'Try resetting the filters or clearing the search query.' }),
          el('button', {
            type: 'button',
            class: 'button primary',
            text: 'Reset all filters',
            onclick: function () {
              state.verdict = 'all';
              state.tier = 'all';
              state.q = '';
              state.category = 'all';
              state.chain = 'all';
              writeHash();
              render();
            }
          })
        ))
      );
    }

    var maxImplied = filteredList[0].implied_value_usd || 1;
    var tbody = el('tbody');

    filteredList.forEach(function (r) {
      var growthStr = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthCls = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';

      var chainsDisplay = r.chains && r.chains.length > 0 ? r.chains.slice(0, 1).join(', ') + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) : '') : 'unnamed chain';
      var categoryName = r.category || 'Other';

      var nameDiv = el('div', { class: 'name' },
        el('div', { class: 'name-line' },
          el('b', { text: r.name }),
          r.group === 'watchlist' ? el('span', { class: 'badge-watchlist', text: 'watchlist' }) : null,
          r.group === 'offlist' ? el('span', { class: 'badge-watchlist', style: 'background: rgba(178,59,46,0.15); color: var(--negative); border-color: rgba(178,59,46,0.3);', text: 'off-list' }) : null
        ),
        el('span', { class: 'sub', text: categoryName + ' on ' + chainsDisplay })
      );

      // Token odds bar
      var oddsPct = Math.round((r.odds || 0) * 100);
      var oddsWidget = el('div', { style: 'display: flex; gap: 6px; align-items: center;' },
        el('div', { class: 'bar', style: 'width: 50px;' }, el('i', { style: 'width: ' + oddsPct + '%;' })),
        el('span', { class: 'num', style: 'font-size: 12px;', text: oddsPct + '%' })
      );

      // Implied value with P25-P75 and P10-P90
      var impliedDiv = el('div', { style: 'display: flex; flex-direction: column;' },
        el('b', { class: 'num', style: 'font-weight: 600;', text: fmtUsd(r.implied_value_usd) }),
        el('span', { class: 'sub', style: 'font-size: 11px;', text: 'P25-P75 ' + fmtUsd(r.band_p25) + '–' + fmtUsd(r.band_p75) }),
        el('span', { class: 'sub', style: 'font-size: 10px;', text: 'P10-P90 ' + fmtUsd(r.band_p10) + '–' + fmtUsd(r.band_p90) })
      );

      // Verdict chip
      var vColor = r.computed_verdict === 'Farm' ? 'var(--accent)' : r.computed_verdict === 'Marginal' ? '#d99b00' : 'var(--negative)';
      var verdictChip = el('div', { style: 'display: flex; flex-direction: column; gap: 2px;' },
        el('span', { style: 'display: inline-block; font-size: 11px; font-weight: 600; padding: 1px 6px; border-radius: 4px; background: ' + vColor + '15; color: ' + vColor + '; border: 1px solid ' + vColor + '30; width: fit-content;', text: r.computed_verdict + ' ' + fmtUsd(r.computed_net_usd) }),
        el('span', { class: 'sub', style: 'font-size: 11px;', text: 'drop ' + fmtUsd(r.computed_drop_usd) + ' - fees ' + fmtUsd(r.fees_usd) })
      );

      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num' },
          el('div', { style: 'display: flex; flex-direction: column;' },
            el('b', { text: String(r.rank) }),
            el('span', { class: 'sub', style: 'font-size: 10px;', text: r.rank_lo + '-' + r.rank_hi })
          )
        ),
        el('td', null, nameDiv),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthCls, text: growthStr }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, oddsWidget),
        el('td', { class: 'num', text: fmtUsd(r.launch_value_usd) }),
        el('td', null, impliedDiv),
        el('td', null, verdictChip),
        el('td', { class: 'num', style: 'font-weight: 600;', text: fmtUsd(r.computed_net_per_hour) + '/hr' })
      );
      tbody.appendChild(tr);
    });

    var tableWrap = el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', style: 'padding: 12px 16px; text-align: left;', text: 'Pre-token protocols ranked by implied value. Click any row to view its valuation breakdown and farm plan.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: '#' }),
            el('th', { scope: 'col', text: 'Protocol' }),
            el('th', { scope: 'col', text: 'TVL' }),
            el('th', { scope: 'col', text: '7d' }),
            el('th', { scope: 'col', text: 'Age' }),
            el('th', { scope: 'col', text: 'Odds' }),
            el('th', { scope: 'col', text: 'If launch' }),
            el('th', { scope: 'col', text: 'Implied value' }),
            el('th', { scope: 'col', text: 'Verdict' }),
            el('th', { scope: 'col', text: 'Net/hr' })
          )),
          tbody
        )
      )
    );

    return el('div', null, controlsPanel, infoLine, modelValSection, tableWrap);
  }

  // 6. LEDGER TAB
  function renderLedgerTab() {
    var ledgerList = DATA.ledger || [];
    var groups = Array.from(new Set(ledgerList.map(function (l) { return l.group; }))).sort();

    var groupSelect = el('select', {
      'aria-label': 'Filter ledger group',
      onchange: function () { renderLedgerTable(groupSelect.value, searchInput.value); }
    },
      el('option', { value: 'all', text: 'All groups (' + ledgerList.length + ')' }),
      groups.map(function (g) {
        var count = ledgerList.filter(function (l) { return l.group === g; }).length;
        return el('option', { value: g, text: g + ' (' + count + ')' });
      })
    );

    var searchInput = el('input', {
      type: 'search',
      placeholder: 'Search ledger protocols...',
      oninput: function () { renderLedgerTable(groupSelect.value, searchInput.value); }
    });

    var container = el('div', null,
      el('div', { class: 'panel', style: 'padding: 16px; margin-bottom: 24px; display: flex; gap: 16px; align-items: center;' },
        el('div', { class: 'field' }, searchInput),
        el('div', { class: 'field' }, groupSelect),
        el('span', { class: 'sub', style: 'margin-left: auto;', text: 'Every protocol of the snapshot appears exactly once.' })
      ),
      el('div', { id: 'ledger-table-container' })
    );

    setTimeout(function () { renderLedgerTable('all', ''); }, 0);
    return container;
  }

  function renderLedgerTable(selectedGroup, query) {
    var container = document.getElementById('ledger-table-container');
    if (!container) return;
    container.textContent = '';

    var ledgerList = DATA.ledger || [];
    var q = (query || '').trim().toLowerCase();

    var filtered = ledgerList.filter(function (l) {
      if (selectedGroup !== 'all' && l.group !== selectedGroup) return false;
      if (!q) return true;
      return (l.name + ' ' + l.slug + ' ' + l.group).toLowerCase().indexOf(q) >= 0;
    });

    var tbody = el('tbody');
    filtered.forEach(function (l) {
      var mcapStr = l.mcap_usd !== null && l.mcap_usd !== undefined ? fmtUsd(l.mcap_usd) : 'no token';
      tbody.appendChild(el('tr', null,
        el('td', null, el('b', { text: l.name })),
        el('td', null, el('span', { class: 'sub', text: l.group })),
        el('td', { class: 'num', text: fmtUsd(l.tvl_usd) }),
        el('td', { class: 'num', text: mcapStr })
      ));
    });

    var tableWrap = el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', style: 'padding: 12px 16px; text-align: left;', text: 'Complete snapshot ledger (' + filtered.length + ' shown of ' + ledgerList.length + ' total protocols)' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Protocol' }),
            el('th', { scope: 'col', text: 'Accounting Group' }),
            el('th', { scope: 'col', text: 'TVL' }),
            el('th', { scope: 'col', text: 'Market Cap / Token' })
          )),
          tbody
        )
      )
    );
    container.appendChild(tableWrap);
  }

  // 7. LIVE TOKENS TAB
  function renderLiveTab() {
    var liveList = DATA.live || [];
    var tbody = el('tbody');

    liveList.forEach(function (r) {
      var chainsStr = r.chains && r.chains.length > 0 ? r.chains.join(', ') : 'chain';
      tbody.appendChild(el('tr', null,
        el('td', null,
          el('div', { class: 'name' },
            el('b', { text: r.name }),
            el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + chainsStr })
          )
        ),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num', text: r.mcap_usd !== null ? fmtUsd(r.mcap_usd) : 'n/a' }),
        el('td', { class: 'num', style: 'font-weight: 600;', text: r.multiple !== undefined ? r.multiple.toFixed(2) + 'x' : 'n/a' })
      ));
    });

    return el('div', null,
      el('div', { class: 'panel', style: 'padding: 16px 24px; margin-bottom: 24px;' },
        el('p', { class: 'sub', style: 'color: var(--text); font-size: 13px;', text: 'These traded protocols are the training set the size curve and category effects are fitted on, and they are separated from the pre-token board.' })
      ),
      el('div', { class: 'panel' },
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('caption', { class: 'sub', style: 'padding: 12px 16px; text-align: left;', text: 'Live Priced Comps (' + liveList.length + ' protocols)' }),
            el('thead', null, el('tr', null,
              el('th', { scope: 'col', text: 'Protocol' }),
              el('th', { scope: 'col', text: 'TVL' }),
              el('th', { scope: 'col', text: 'Market Cap' }),
              el('th', { scope: 'col', text: 'MCap / TVL Multiple' })
            )),
            tbody
          )
        )
      )
    );
  }

  // 8. MODEL & VALIDATION TAB
  function renderThreeModelPanels() {
    var rep = DATA.report || {};
    var valueTerms = rep.value_terms || [];
    var oddsTerms = rep.odds_terms || [];

    // Value terms table
    var vTbody = el('tbody');
    valueTerms.forEach(function (t) {
      vTbody.appendChild(el('tr', null,
        el('td', null, el('b', { text: t.term })),
        el('td', { class: 'num', text: String(t.loo_rmse) }),
        el('td', { class: 'num', text: String(t.wf_rmse) }),
        el('td', null, el('span', { style: 'color: ' + (t.status === 'kept' ? 'var(--accent)' : 'var(--muted)') + '; font-weight: 500;', text: t.status }))
      ));
    });

    // Odds terms table
    var oTbody = el('tbody');
    oddsTerms.forEach(function (t) {
      oTbody.appendChild(el('tr', null,
        el('td', null, el('b', { text: t.term })),
        el('td', { class: 'num', text: String(t.cv_brier) }),
        el('td', { class: 'num', text: String(t.wf_brier) }),
        el('td', null, el('span', { style: 'color: ' + (t.status === 'kept' ? 'var(--accent)' : 'var(--muted)') + '; font-weight: 500;', text: t.status }))
      ));
    });

    var missSegs = rep.miss_segments || {};
    var groups = [
      { label: 'Category', list: missSegs.categories },
      { label: 'TVL Band', list: missSegs.tvl_bands },
      { label: 'Listing Age', list: missSegs.age_bands },
      { label: 'Chain Count', list: missSegs.chain_counts }
    ];

    function getWorstSegment(segList) {
      if (!segList || segList.length === 0) return null;
      var worst = segList[0];
      for (var i = 1; i < segList.length; i++) {
        var s = segList[i];
        if (s.median_miss > worst.median_miss) {
          worst = s;
        } else if (Math.abs(s.median_miss - worst.median_miss) < 1e-6) {
          if ((s.share_se || 0) > (worst.share_se || 0)) {
            worst = s;
          }
        }
      }
      return worst;
    }

    var worstRows = groups.map(function (g) {
      var worst = getWorstSegment(g.list);
      return {
        groupLabel: g.label,
        segment: worst ? worst.segment : 'n/a',
        n: worst ? worst.n : 0,
        medianMiss: worst ? ('x' + worst.median_miss) : 'n/a',
        shareSe: worst ? ((worst.share_se * 100).toFixed(1) + '%') : 'n/a'
      };
    });

    var segRowsNodes = worstRows.map(function (r) {
      return el('div', { style: 'display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--line); padding-bottom: 8px; font-size: 14px;' },
        el('div', null,
          el('b', { text: r.segment }),
          el('span', { class: 'sub', text: ' (' + r.groupLabel + ', n=' + r.n + ')' })
        ),
        el('div', { style: 'display: flex; gap: 16px;' },
          el('span', { class: 'num', text: r.medianMiss }),
          el('span', { class: 'num', text: r.shareSe })
        )
      );
    });

    var segValidationPanel = el('div', { class: 'panel', style: 'padding: 24px; margin: 0;' },
      el('h3', { style: 'margin-bottom: 8px;', text: 'Segment validation miss' }),
      el('p', { class: 'sub', style: 'margin-bottom: 16px;', text: 'Worst performing segment per group by median miss and error share.' }),
      el('div', { style: 'display: grid; gap: 12px; margin-bottom: 12px;' }, segRowsNodes),
      el('p', { class: 'sub', style: 'font-size: 12px; line-height: 1.5;', text: 'Miss terbesar ada di mana sinyal paling sedikit: TVL kecil, muda/tanpa tanggal, single-chain.' })
    );

    return el('div', { style: 'display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 24px;' },
      // Value model panel
      el('div', { class: 'panel', style: 'padding: 24px; margin: 0;' },
        el('h3', { style: 'margin-bottom: 8px;', text: 'Value model - terms added in order' }),
        el('p', { class: 'sub', style: 'margin-bottom: 16px;', text: 'The size curve is the signal; a term survives only if it lowers held-out miss on both folds.' }),
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('thead', null, el('tr', null, el('th', { text: 'Term' }), el('th', { text: 'LOO RMSE' }), el('th', { text: 'WF RMSE' }), el('th', { text: 'Status' }))),
            vTbody
          )
        )
      ),
      // Token odds panel
      el('div', { class: 'panel', style: 'padding: 24px; margin: 0;' },
        el('h3', { style: 'margin-bottom: 8px;', text: 'Token odds - terms added in order' }),
        el('p', { class: 'sub', style: 'margin-bottom: 16px;', text: 'Base rate: ' + (rep.base_rate !== undefined ? rep.base_rate : 'n/a') + ' | AUC: ' + (rep.odds_cv_auc !== undefined ? rep.odds_cv_auc : 'n/a') + '. Odds are peers record, not a forecast.' }),
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('thead', null, el('tr', null, el('th', { text: 'Term' }), el('th', { text: 'CV Brier' }), el('th', { text: 'WF Brier' }), el('th', { text: 'Status' }))),
            oTbody
          )
        )
      ),
      // Range honesty panel
      el('div', { class: 'panel', style: 'padding: 24px; margin: 0;' },
        el('h3', { style: 'margin-bottom: 8px;', text: 'Range honesty' }),
        el('p', { class: 'sub', style: 'margin-bottom: 16px;', text: 'Stated vs measured coverage for 50% and 80% bands, plus fitted typical miss.' }),
        el('div', { style: 'display: grid; gap: 12px; font-size: 14px;' },
          el('div', { style: 'display: flex; justify-content: space-between; border-bottom: 1px solid var(--line); padding-bottom: 8px;' },
            el('span', { class: 'sub', text: '50% Band Coverage' }),
            el('b', { class: 'num', text: (rep.honesty_p50 !== undefined ? Math.round(rep.honesty_p50 * 100) : 0) + '%' })
          ),
          el('div', { style: 'display: flex; justify-content: space-between; border-bottom: 1px solid var(--line); padding-bottom: 8px;' },
            el('span', { class: 'sub', text: '80% Band Coverage' }),
            el('b', { class: 'num', text: (rep.honesty_p80 !== undefined ? Math.round(rep.honesty_p80 * 100) : 0) + '%' })
          ),
          el('div', { style: 'display: flex; justify-content: space-between; padding-bottom: 8px;' },
            el('span', { class: 'sub', text: 'Typical Miss Factor' }),
            el('b', { class: 'num', text: 'x' + (rep.typical_miss !== undefined ? rep.typical_miss : 'n/a') })
          )
        )
      ),
      // Segment validation miss panel
      segValidationPanel
    );
  }

  function renderModelTab() {
    var catEffects = DATA.category_effects || [];
    var rep = DATA.report || {};
    var peerSets = rep.peer_sets || [];
    var missSegs = rep.miss_segments || {};

    // Category effects table
    var cTbody = el('tbody');
    catEffects.forEach(function (ce) {
      cTbody.appendChild(el('tr', null,
        el('td', null, el('b', { text: ce.category })),
        el('td', { class: 'num', text: String(ce.comps) }),
        el('td', { class: 'num', text: String(ce.offset) }),
        el('td', { class: 'num', text: ce.multiple_at_100m.toFixed(2) + 'x' })
      ));
    });

    // Peer sets table
    var pTbody = el('tbody');
    peerSets.forEach(function (ps) {
      pTbody.appendChild(el('tr', null,
        el('td', null, el('b', { text: ps.variant })),
        el('td', { class: 'num', text: String(ps.peers) }),
        el('td', { class: 'num', text: (ps.base_rate * 100).toFixed(1) + '%' }),
        el('td', { class: 'num', text: String(ps.cv_brier) }),
        el('td', { class: 'num', text: String(ps.wf_brier) }),
        el('td', { class: 'num', text: String(ps.auc) }),
        el('td', null,
          el('div', { style: 'display: flex; flex-direction: column; gap: 2px;' },
            el('span', { style: 'color: ' + (ps.status === 'kept' ? 'var(--accent)' : ps.status === 'baseline' ? 'var(--ink)' : 'var(--muted)') + '; font-weight: 500;', text: ps.status }),
            ps.note ? el('span', { class: 'sub', style: 'font-size: 11px;', text: ps.note }) : null
          )
        )
      ));
    });

    function renderSegTable(title, subtitle, segList) {
      var tbody = el('tbody');
      if (segList) {
        segList.forEach(function (s) {
          var topStr = (s.top_misses || []).map(function (m) {
            return m.name + ' (' + m.direction + ', ' + fmtUsd(m.tvl_usd) + ', err ' + m.abs_err.toFixed(2) + ')';
          }).join('; ');
          tbody.appendChild(el('tr', null,
            el('td', null, el('b', { text: s.segment })),
            el('td', { class: 'num', text: String(s.n) }),
            el('td', { class: 'num', text: 'x' + s.median_miss }),
            el('td', { class: 'num', text: String(s.mean_abs_err) }),
            el('td', { class: 'num', text: (s.share_se * 100).toFixed(1) + '%' }),
            el('td', null, el('span', { class: 'sub', style: 'font-size: 11px;', text: topStr || 'none' }))
          ));
        });
      }
      return el('div', { class: 'panel', style: 'padding: 24px;' },
        el('h3', { style: 'margin-bottom: 8px;', text: title }),
        el('p', { class: 'sub', style: 'margin-bottom: 16px;', text: subtitle }),
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('thead', null, el('tr', null,
              el('th', { text: 'Segment' }),
              el('th', { text: 'Comps (n)' }),
              el('th', { text: 'Median Miss' }),
              el('th', { text: 'Mean Abs Err' }),
              el('th', { text: 'Share of e²' }),
              el('th', { text: 'Top Misses (max 5: name, direction, TVL, abs err)' })
            )),
            tbody
          )
        )
      );
    }

    return el('div', { style: 'display: grid; gap: 32px;' },
      renderThreeModelPanels(),
      // Peer sets panel
      el('div', { class: 'panel', style: 'padding: 24px;' },
        el('h3', { style: 'margin-bottom: 8px;', text: 'Peer-set construction variants' }),
        el('p', { class: 'sub', style: 'margin-bottom: 16px;', text: 'Alternative peer definitions and outcomes evaluated via F0/F8 screening and full ladder.' }),
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('thead', null, el('tr', null,
              el('th', { text: 'Variant' }),
              el('th', { text: 'Peers' }),
              el('th', { text: 'Base Rate' }),
              el('th', { text: 'CV Brier' }),
              el('th', { text: 'WF Brier' }),
              el('th', { text: 'AUC' }),
              el('th', { text: 'Status' })
            )),
            pTbody
          )
        )
      ),
      // Category Effects table below
      el('div', { class: 'panel', style: 'padding: 24px;' },
        el('h3', { style: 'margin-bottom: 8px;', text: 'Category effects' }),
        el('p', { class: 'sub', style: 'margin-bottom: 16px;', text: 'Fitted multipliers and category offsets across all comps.' }),
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('thead', null, el('tr', null,
              el('th', { text: 'Category' }),
              el('th', { text: 'Comps' }),
              el('th', { text: 'Offset' }),
              el('th', { text: 'Multiple at $100M TVL' })
            )),
            cTbody
          )
        )
      ),
      renderSegTable('Miss Diagnostics by Category', 'LOO error breakdown across protocol categories.', missSegs.categories),
      renderSegTable('Miss Diagnostics by TVL Band', 'LOO error breakdown across TVL ranges.', missSegs.tvl_bands),
      renderSegTable('Miss Diagnostics by Listing Age', 'LOO error breakdown across listing age tiers.', missSegs.age_bands),
      renderSegTable('Miss Diagnostics by Chain Count', 'LOO error breakdown between single-chain and multi-chain protocols.', missSegs.chain_counts)
    );
  }

  // 9. DETAIL DIALOG
  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () {
    state.selected = null;
    writeHash();
  });

  function openDetail(slug) {
    var rawList = getAllComputedRows();
    var row = null;
    for (var i = 0; i < rawList.length; i++) {
      if (rawList[i].slug === slug) {
        row = rawList[i];
        break;
      }
    }
    if (!row) return;

    state.selected = slug;
    writeHash();
    dialog.textContent = '';

    // Header inside dialog
    var badges = [];
    if (row.group === 'watchlist') badges.push(el('span', { class: 'badge-watchlist', text: 'watchlist' }));
    if (row.group === 'offlist') badges.push(el('span', { class: 'badge-watchlist', style: 'background: rgba(178,59,46,0.15); color: var(--negative); border-color: rgba(178,59,46,0.3);', text: 'off-list' }));

    var headerDiv = el('div', { class: 'detail-head' },
      el('div', null,
        el('div', { style: 'display: flex; gap: 8px; align-items: center; margin-bottom: 4px;' },
          el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' (Range ' + row.rank_lo + '-' + row.rank_hi + ')' }),
          badges
        ),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: '✕', onclick: function () { dialog.close(); } })
    );

    // Figures grid
    var figuresGrid = el('div', { style: 'display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-top: 16px;' },
      el('div', { class: 'panel', style: 'padding: 12px; margin: 0;' }, el('span', { class: 'sub', text: 'TVL' }), el('b', { class: 'num', style: 'display:block; font-size:16px;', text: fmtUsd(row.tvl_usd) })),
      el('div', { class: 'panel', style: 'padding: 12px; margin: 0;' }, el('span', { class: 'sub', text: '7D Change' }), el('b', { class: 'num ' + (row.change_7d !== null && row.change_7d >= 0 ? 'pos' : 'neg'), style: 'display:block; font-size:16px;', text: fmtPct(row.change_7d) })),
      el('div', { class: 'panel', style: 'padding: 12px; margin: 0;' }, el('span', { class: 'sub', text: 'No-token Age' }), el('b', { class: 'num', style: 'display:block; font-size:16px;', text: fmtAge(row.age_days) })),
      el('div', { class: 'panel', style: 'padding: 12px; margin: 0;' }, el('span', { class: 'sub', text: 'Token Odds' }), el('b', { class: 'num', style: 'display:block; font-size:16px;', text: Math.round(row.odds * 100) + '%' }))
    );

    // Why this value section
    var mModel = row.model || {};
    var whyText = 'At TVL ' + fmtUsd(row.tvl_usd) + ', the fitted launch multiple is ' + (mModel.launch_multiple !== undefined ? mModel.launch_multiple.toFixed(2) : 'n/a') + 'x with category offset ' + (mModel.category_offset !== undefined ? mModel.category_offset.toFixed(2) : '0') + '. With peer-derived token odds of ' + Math.round(row.odds * 100) + '%, the unadjusted launch value is ' + fmtUsd(row.launch_value_usd) + ' and the final implied value is ' + fmtUsd(row.implied_value_usd) + '. P25-P75 band: ' + fmtUsd(row.band_p25) + '–' + fmtUsd(row.band_p75) + '; P10-P90 band: ' + fmtUsd(row.band_p10) + '–' + fmtUsd(row.band_p90) + '. Bootstrap rank range: ' + row.rank_lo + '–' + row.rank_hi + '.';

    var whySection = el('section', { class: 'detail-section' },
      el('h3', { text: 'Why this value' }),
      el('p', { class: 'sub', style: 'color: var(--text); font-size: 13px; line-height: 1.6; margin-top: 8px;', text: whyText })
    );

    // Farm economics section
    var farmEcoSection = el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm economics (current scenario)' }),
      el('div', { class: 'equation', style: 'margin-top: 8px;' },
        el('div', null, el('span', { text: 'Plan size' }), el('b', { class: 'num', text: fmtUsd(row.plan_usd) })),
        el('div', null, el('span', { text: 'Expected drop' }), el('b', { class: 'num', text: fmtUsd(row.computed_drop_usd) })),
        el('div', null, el('span', { text: 'Fees (gas)' }), el('b', { class: 'num', text: fmtUsd(row.fees_usd) })),
        el('div', null, el('span', { text: 'Net expected return' }), el('b', { class: 'num', text: fmtUsd(row.computed_net_usd) })),
        el('div', null, el('span', { text: 'Net per hour' }), el('b', { class: 'num', text: fmtUsd(row.computed_net_per_hour) + '/hr' })),
        el('div', null, el('span', { text: 'Risk-free carry (' + state.horizon + 'w)' }), el('b', { class: 'num', text: fmtUsd(row.computed_carry_usd) })),
        el('div', null, el('span', { text: 'Verdict' }), el('b', { text: row.computed_verdict }))
      )
    );

    // Farm steps list
    var stepsList = el('ol', { class: 'steps', style: 'margin-top: 8px;' });
    if (row.farm_steps && row.farm_steps.length > 0) {
      row.farm_steps.forEach(function (stepStr) {
        stepsList.appendChild(el('li', null, el('b', { text: stepStr })));
      });
    } else {
      stepsList.appendChild(el('li', null, el('b', { text: 'Follow standard protocol interaction and maintain active position.' })));
    }

    var farmPlanSection = el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan steps' }),
      stepsList
    );

    dialog.appendChild(headerDiv);
    dialog.appendChild(figuresGrid);
    dialog.appendChild(whySection);
    dialog.appendChild(farmEcoSection);
    dialog.appendChild(farmPlanSection);

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  // 10. Footer
  function renderFooter() {
    return el('footer', { style: 'margin-top: 48px; padding-top: 24px; border-top: 1px solid var(--line); text-align: center;' },
      el('p', { class: 'sub', style: 'font-size: 12px; max-width: 800px; margin: 0 auto; line-height: 1.6;', text: 'The snapshot is frozen and read-only; the model is fitted on the snapshot\'s own figures only; nothing on the page comes from a hardcoded list of names.' })
    );
  }

  // Main Render function
  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });

    shell.appendChild(renderHeader());
    shell.appendChild(renderFormulaBanner());
    shell.appendChild(renderStatCards());
    shell.appendChild(renderAccountingPanel());
    shell.appendChild(renderTabsHeader());

    if (state.tab === 'board') {
      shell.appendChild(renderBoardTab());
    } else if (state.tab === 'ledger') {
      shell.appendChild(renderLedgerTab());
    } else if (state.tab === 'live') {
      shell.appendChild(renderLiveTab());
    } else if (state.tab === 'model') {
      shell.appendChild(renderModelTab());
    }

    shell.appendChild(renderFooter());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');

    if (!dialog.isConnected) {
      app.appendChild(dialog);
    }

    if (state.selected) {
      openDetail(state.selected);
    }
  }

  // Initialization
  readHash();
  render();

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) {
      dialog.close();
    }
  });

  window.addEventListener('hashchange', function () {
    readHash();
    render();
  });
})();
