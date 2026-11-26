(function () {
  'use strict';

  const data = window.RADAR;
  if (!data) return;

  const model = data.model || {};

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function impliedOf(row, m) {
    let multiple = row.category_multiple;
    if (multiple == null || !isFinite(multiple)) {
      multiple = m.overall_multiple != null && isFinite(m.overall_multiple) ? m.overall_multiple : (m.base_multiple || 0.25);
    }
    const change7d = row.change_7d;
    const growth = clamp(change7d != null && isFinite(change7d) ? change7d : 0, m.growth_floor, m.growth_cap);
    const growthMult = 1 + (growth / 100) * m.growth_weight;
    const age = row.age_days != null && isFinite(row.age_days) ? row.age_days : m.unknown_age_days;
    const maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    const chainsLen = (row.chains || []).length;
    const reach = 1 + m.reach_per_chain * Math.min(chainsLen, m.reach_max_chains);
    return Math.max(1, Math.round(row.tvl_usd * multiple * growthMult * maturity * reach));
  }

  function farmSteps(p) {
    const chains = p.chains || [];
    const chain = chains.length > 0 ? chains[0] : 'its main chain';
    const tvl = p.tvl_usd || 0;
    let capital = 50;
    if (tvl >= 5000000000) capital = 250;
    else if (tvl >= 1000000000) capital = 150;
    else if (tvl >= 100000000) capital = 100;

    const age = p.age_days;
    let hold = 30;
    if (age == null) hold = 30;
    else if (age < 180) hold = 60;
    else if (age < 365) hold = 45;

    const cat = (p.category || '').toLowerCase();
    let actionText = '';
    if (cat.includes('lend') || cat.includes('cdp') || cat.includes('collateral')) {
      actionText = `Supply $${capital} of USDC to ${p.name} on ${chain} and keep the position open.`;
    } else if (cat.includes('dex') || cat.includes('yield') || cat.includes('leveraged farm')) {
      actionText = `Provide $${capital} of liquidity to ${p.name}'s main pool on ${chain} and keep the position open.`;
    } else if (cat.includes('bridge')) {
      actionText = `Bridge $${capital} of USDC to ${chain} through ${p.name} and use the bridged funds in its app.`;
    } else if (cat.includes('staking') || cat.includes('restak')) {
      actionText = `Stake $${capital} of the chain's staking asset through ${p.name} and keep the receipt.`;
    } else if (cat.includes('perpetual') || cat.includes('derivative')) {
      actionText = `Deposit $${capital} of USDC as margin on ${p.name} and open one small hedge.`;
    } else if (cat.includes('prediction')) {
      actionText = `Fund $${capital} and place one market position on ${p.name}.`;
    } else if (cat.includes('curator') || cat.includes('allocator')) {
      actionText = `Deposit $${capital} into a ${p.name} vault on ${chain} and keep the shares.`;
    } else if (cat.includes('stable')) {
      actionText = `Mint or deposit $${capital} of the stable asset through ${p.name} on ${chain}.`;
    } else if (cat.includes('rwa')) {
      actionText = `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
    } else if (cat.includes('insurance')) {
      actionText = `Buy $${capital} of cover from ${p.name} on ${chain} and keep the policy.`;
    } else {
      actionText = `Deposit $${capital} of USDC into ${p.name} on ${chain} and keep the position open.`;
    }

    const gas = capital >= 150 ? 8 : 4;

    const stepsRaw = [
      {
        text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
        cost: `under $3 of gas for the first transaction`,
        time: `5 minutes`
      },
      {
        text: actionText,
        cost: `$${capital} of capital and about $${gas} of gas`,
        time: `15 minutes to set up`
      },
      {
        text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
        cost: `about $2 of gas a week`,
        time: `10 minutes a week`
      },
      {
        text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
        cost: `the $${capital} stays in the position`,
        time: `${hold} days`
      },
      {
        text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
        cost: `no fee to check, and never pay to claim`,
        time: `10 minutes`
      },
      {
        text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
        cost: `nothing but the log`,
        time: `5 minutes`
      },
      {
        text: `Watch the protocol's own X account and blog for a token launch announcement, and be ready to claim in the first window it names.`,
        cost: `nothing to watch`,
        time: `5 minutes a week`
      }
    ];

    return stepsRaw.map(s => {
      let str = `${s.text} Cost: ${s.cost}. Time: ${s.time}.`;
      if (str.length > 600) {
        str = str.slice(0, 597) + '...';
      }
      if (str.length < 20) {
        str = str.padEnd(20, ' ');
      }
      return str;
    });
  }

  function fmtUsd(n) {
    if (n == null || isNaN(n)) return 'n/a';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n).toLocaleString();
  }

  function fmtPct(n) {
    if (n == null || isNaN(n)) return 'n/a';
    return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
  }

  function fmtAge(days) {
    if (days == null || isNaN(days)) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return days + 'd';
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') node.className = v;
        else if (k === 'for') node.setAttribute('for', v);
        else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v != null) {
          node.setAttribute(k, v);
        }
      }
    }
    for (const child of children) {
      if (child == null) continue;
      if (Array.isArray(child)) {
        for (const c of child) {
          if (c != null) {
            node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
          }
        }
      } else {
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      }
    }
    return node;
  }

  const hashParams = new URLSearchParams(window.location.hash.slice(1));
  const state = {
    tab: hashParams.get('tab') === 'live' ? 'live' : 'pre',
    search: hashParams.get('q') || '',
    category: hashParams.get('category') || 'all',
    sortCol: hashParams.get('sort') || 'rank',
    sortDir: hashParams.get('dir') === 'desc' ? 'desc' : 'asc',
    selectedSlug: hashParams.get('p') || null
  };

  const rows = (data.rows || []).map(r => {
    const implied = impliedOf(r, model);
    return { ...r, implied_value_usd: implied };
  });

  const liveRows = data.live || [];

  const catSet = new Set();
  rows.forEach(r => { if (r.category) catSet.add(r.category); });
  liveRows.forEach(r => { if (r.category) catSet.add(r.category); });
  const categories = Array.from(catSet).sort();

  function updateHash() {
    const p = new URLSearchParams();
    if (state.tab === 'live') p.set('tab', 'live');
    if (state.search) p.set('q', state.search);
    if (state.category && state.category !== 'all') p.set('category', state.category);
    if (state.sortCol && state.sortCol !== 'rank') p.set('sort', state.sortCol);
    if (state.sortDir && state.sortDir !== 'asc') p.set('dir', state.sortDir);
    if (state.selectedSlug) p.set('p', state.selectedSlug);
    const str = p.toString();
    window.location.hash = str ? '#' + str : '#';
  }

  function render() {
    const root = document.getElementById('app') || document.body;
    root.innerHTML = '';

    const shell = el('div', { class: 'shell' });

    const topHeader = el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark' }, '⚡'),
        el('span', { class: 'brand-name' }, 'Token Radar')
      ),
      el('div', { class: 'top-meta' },
        `Snapshot ${data.as_of} • DefiLlama protocol index • ${data.model_version} model`
      )
    );
    shell.appendChild(topHeader);

    const floorMillions = Math.round(data.floor_usd / 1e6);
    const ledeSection = el('section', { class: 'lede-section' },
      el('h1', {}, `${data.watchlist_size} watchlist protocols, ranked by implied value`),
      el('p', {}, `Protocols with TVL of $${floorMillions}M and above form the watchlist scored by the radar model. There are ${data.early_size} early rows below the floor.`)
    );
    shell.appendChild(ledeSection);

    const factsDiv = el('div', { class: 'facts' },
      el('div', { class: 'fact' },
        el('strong', {}, `${data.watchlist_size} / ${data.watchlist_size}`),
        el('span', {}, 'Watchlist covered')
      ),
      el('div', { class: 'fact' },
        el('strong', {}, String(data.board_size)),
        el('span', {}, 'Pre-token rows scored')
      ),
      el('div', { class: 'fact' },
        el('strong', {}, String(data.early_size)),
        el('span', {}, 'Early rows below the floor')
      ),
      el('div', { class: 'fact' },
        el('strong', {}, String(data.live_size)),
        el('span', {}, 'Live-token protocols set aside')
      )
    );
    shell.appendChild(factsDiv);

    const controls = el('div', { class: 'controls' },
      el('div', { class: 'field' },
        el('input', {
          type: 'text',
          placeholder: 'Search name, category, chain...',
          value: state.search,
          onInput: e => {
            state.search = e.target.value;
            updateHash();
            render();
          }
        })
      ),
      el('div', { class: 'field' },
        el('select', {
          onchange: e => {
            state.category = e.target.value;
            updateHash();
            render();
          }
        },
          el('option', { value: 'all' }, 'All categories'),
          ...categories.map(c => el('option', { value: c, ...(state.category === c ? { selected: true } : {}) }, c))
        )
      ),
      el('div', { class: 'tabs' },
        el('button', {
          class: state.tab === 'pre' ? 'primary' : '',
          'aria-pressed': state.tab === 'pre' ? 'true' : 'false',
          onclick: () => {
            state.tab = 'pre';
            updateHash();
            render();
          }
        }, 'Pre-token'),
        el('button', {
          class: state.tab === 'live' ? 'primary' : '',
          'aria-pressed': state.tab === 'live' ? 'true' : 'false',
          onclick: () => {
            state.tab = 'live';
            updateHash();
            render();
          }
        }, 'Live token')
      )
    );
    shell.appendChild(controls);

    const query = state.search.toLowerCase().trim();
    const catFilter = state.category;

    if (state.tab === 'pre') {
      let filtered = rows.filter(r => {
        if (catFilter !== 'all' && r.category !== catFilter) return false;
        if (query) {
          const matchName = (r.name || '').toLowerCase().includes(query);
          const matchCat = (r.category || '').toLowerCase().includes(query);
          const matchChain = (r.chains || []).some(c => c.toLowerCase().includes(query));
          if (!matchName && !matchCat && !matchChain) return false;
        }
        return true;
      });

      filtered.sort((a, b) => {
        let va, vb;
        if (state.sortCol === 'rank') {
          va = a.rank; vb = b.rank;
        } else if (state.sortCol === 'name') {
          va = (a.name || '').toLowerCase(); vb = (b.name || '').toLowerCase();
        } else if (state.sortCol === 'tvl') {
          va = a.tvl_usd || 0; vb = b.tvl_usd || 0;
        } else if (state.sortCol === 'change_7d') {
          va = a.change_7d ?? -999999; vb = b.change_7d ?? -999999;
        } else if (state.sortCol === 'age') {
          va = a.age_days ?? -1; vb = b.age_days ?? -1;
        } else if (state.sortCol === 'implied') {
          va = a.implied_value_usd || 0; vb = b.implied_value_usd || 0;
        } else {
          va = a.rank; vb = b.rank;
        }

        if (va < vb) return state.sortDir === 'asc' ? -1 : 1;
        if (va > vb) return state.sortDir === 'asc' ? 1 : -1;
        return 0;
      });

      const countLine = el('div', { class: 'count' }, `${filtered.length} rows shown`);
      shell.appendChild(countLine);

      if (filtered.length === 0) {
        const empty = el('div', { class: 'empty' },
          el('p', {}, 'No protocol matches that filter'),
          el('button', {
            class: 'button primary',
            onclick: () => {
              state.search = '';
              state.category = 'all';
              updateHash();
              render();
            }
          }, 'Clear filters')
        );
        shell.appendChild(empty);
      } else {
        const maxImplied = Math.max(...filtered.map(r => r.implied_value_usd || 1));

        const tableWrap = el('div', { class: 'table-wrap' },
          el('table', {},
            el('caption', {}, 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.'),
            el('thead', {},
              el('tr', {},
                th('Rank', 'rank'),
                th('Protocol', 'name'),
                th('TVL', 'tvl'),
                th('7d', 'change_7d'),
                th('Age', 'age'),
                th('Implied value', 'implied'),
                th('Token', 'token')
              )
            ),
            el('tbody', {},
              ...filtered.map(r => {
                const chainsSub = (r.chains || []).slice(0, 2).join(', ');
                const catSub = r.category || 'unknown';
                const pct = r.change_7d;
                const pctClass = pct == null ? '' : (pct >= 0 ? 'pos' : 'neg');
                const barWidth = Math.max(2, Math.round(((r.implied_value_usd || 0) / maxImplied) * 100));

                const tr = el('tr', {
                  tabindex: '0',
                  onclick: () => openDetail(r.slug),
                  onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
                },
                  el('td', { class: 'num' }, String(r.rank)),
                  el('td', { class: 'name' },
                    el('strong', {}, r.name),
                    el('div', { class: 'sub' }, `${catSub} • ${chainsSub}`)
                  ),
                  el('td', { class: 'num' }, fmtUsd(r.tvl_usd)),
                  el('td', { class: `num ${pctClass}` }, fmtPct(pct)),
                  el('td', { class: 'num' }, fmtAge(r.age_days)),
                  el('td', { class: 'implied' },
                    el('div', { class: 'bar', style: `width: ${barWidth}%` }),
                    el('span', {}, fmtUsd(r.implied_value_usd))
                  ),
                  el('td', { class: 'status' }, 'no token')
                );
                return tr;
              })
            )
          )
        );
        shell.appendChild(tableWrap);
      }

      const modelPanel = el('div', { class: 'panel model' },
        el('h3', {}, 'How implied value is computed'),
        el('p', {}, 'Every row is scored by one function and no name is special-cased.'),
        el('div', { class: 'formula' },
          `implied = round( tvl_usd x <category multiple for this row's category> x (1 + clamp(change_7d, ${model.growth_floor}, ${model.growth_cap}) / 100 x ${model.growth_weight}) x (${model.maturity_floor} + min(age_days, ${model.maturity_days}) / ${model.maturity_days} x ${model.maturity_range}) x (1 + ${model.reach_per_chain} x min(chains, ${model.reach_max_chains})) )`
        ),
        el('p', {}, 'The category multiple is the median market-cap-to-TVL ratio of the live-token protocols in that category (from the same snapshot), TVL and seven-day growth come from the snapshot, age is the time since first listing (an unlisted age uses ' + model.unknown_age_days + ' days), and the early radar is every pre-token protocol below the watchlist floor.')
      );
      shell.appendChild(modelPanel);

    } else {
      let filteredLive = liveRows.filter(r => {
        if (catFilter !== 'all' && r.category !== catFilter) return false;
        if (query) {
          const matchName = (r.name || '').toLowerCase().includes(query);
          const matchCat = (r.category || '').toLowerCase().includes(query);
          const matchChain = (r.chains || []).some(c => c.toLowerCase().includes(query));
          if (!matchName && !matchCat && !matchChain) return false;
        }
        return true;
      });

      const countLine = el('div', { class: 'count' }, `${filteredLive.length} live-token protocols`);
      shell.appendChild(countLine);

      if (filteredLive.length === 0) {
        const empty = el('div', { class: 'empty' },
          el('p', {}, 'No live-token protocol matches that filter'),
          el('button', {
            class: 'button primary',
            onclick: () => {
              state.search = '';
              state.category = 'all';
              updateHash();
              render();
            }
          }, 'Clear filters')
        );
        shell.appendChild(empty);
      } else {
        const tableWrap = el('div', { class: 'table-wrap' },
          el('table', {},
            el('caption', {}, 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.'),
            el('thead', {},
              el('tr', {},
                el('th', {}, 'Status'),
                el('th', {}, 'Protocol'),
                el('th', {}, 'TVL'),
                el('th', {}, '7d'),
                el('th', {}, 'Market cap'),
                el('th', {}, 'Token')
              )
            ),
            el('tbody', {},
              ...filteredLive.map(r => {
                const chainsSub = (r.chains || []).slice(0, 2).join(', ');
                const catSub = r.category || 'unknown';
                const pct = r.change_7d;
                const pctClass = pct == null ? '' : (pct >= 0 ? 'pos' : 'neg');

                return el('tr', {},
                  el('td', { class: 'status' }, 'live'),
                  el('td', { class: 'name' },
                    el('strong', {}, r.name),
                    el('div', { class: 'sub' }, `${catSub} • ${chainsSub}`)
                  ),
                  el('td', { class: 'num' }, fmtUsd(r.tvl_usd)),
                  el('td', { class: `num ${pctClass}` }, fmtPct(pct)),
                  el('td', { class: 'num' }, fmtUsd(r.mcap_usd)),
                  el('td', { class: 'status' }, 'trading')
                );
              })
            )
          )
        );
        shell.appendChild(tableWrap);
      }
    }

    root.appendChild(shell);

    if (state.selectedSlug) {
      renderDetailDialog(rows);
    }
  }

  function th(label, colKey) {
    const active = state.sortCol === colKey;
    const arrow = active ? (state.sortDir === 'asc' ? ' ▲' : ' ▼') : '';
    return el('th', {
      onclick: () => {
        if (state.sortCol === colKey) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortCol = colKey;
          state.sortDir = 'asc';
        }
        updateHash();
        render();
      },
      style: 'cursor: pointer;'
    }, label + arrow);
  }

  function openDetail(slug) {
    state.selectedSlug = slug;
    updateHash();
    render();
  }

  function closeDetail() {
    state.selectedSlug = null;
    updateHash();
    render();
  }

  function renderDetailDialog(allRows) {
    const row = allRows.find(r => r.slug === state.selectedSlug);
    if (!row) return;

    const chainsList = row.chains || [];
    const chainsStr = chainsList.join(', ');
    const catName = row.category || 'unknown';

    let multiple = row.category_multiple;
    if (multiple == null || !isFinite(multiple)) {
      multiple = model.overall_multiple != null && isFinite(model.overall_multiple) ? model.overall_multiple : (model.base_multiple || 0.25);
    }
    const change7d = row.change_7d;
    const growth = clamp(change7d != null && isFinite(change7d) ? change7d : 0, model.growth_floor, model.growth_cap);
    const growthMult = 1 + (growth / 100) * model.growth_weight;
    const age = row.age_days != null && isFinite(row.age_days) ? row.age_days : model.unknown_age_days;
    const maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    const reach = 1 + model.reach_per_chain * Math.min(chainsList.length, model.reach_max_chains);

    const computedImplied = Math.max(1, Math.round(row.tvl_usd * multiple * growthMult * maturity * reach));
    const matchesBoard = computedImplied === row.implied_value_usd;
    const matchText = matchesBoard ? 'the same number board.json carries' : 'warning: computed implied value differs from board.json (data may be stale)';

    const steps = farmSteps(row);

    const dialog = el('div', { class: 'detail', role: 'dialog', 'aria-modal': 'true' },
      el('div', { class: 'detail-head' },
        el('h2', {}, `#${row.rank} ${row.name}`),
        el('div', { class: 'sub' }, `${catName} • ${chainsStr}`),
        el('button', { class: 'close', onclick: closeDetail }, '×')
      ),
      el('div', { class: 'detail-section' },
        el('h3', {}, 'Implied value'),
        el('ul', { class: 'equation' },
          el('li', {}, `TVL: ${fmtUsd(row.tvl_usd)}`),
          el('li', {}, `Seven-day growth: ${fmtPct(row.change_7d)} (clamped to ${growth}%)`),
          el('li', {}, `Age with no token: ${fmtAge(row.age_days)} (used ${age} days)`),
          el('li', {}, `Category multiple: ${multiple.toFixed(4)} (${catName})`),
          el('li', {}, `Growth multiplier: ${growthMult.toFixed(4)}`),
          el('li', {}, `Maturity multiplier: ${maturity.toFixed(4)}`),
          el('li', {}, `Chain reach: ${reach.toFixed(4)} (${chainsList.length} chains)`),
          el('li', {}, `Implied value: ${fmtUsd(computedImplied)} (${matchText})`)
        )
      ),
      el('div', { class: 'detail-section' },
        el('h3', {}, 'Farm plan'),
        el('ol', { class: 'steps' },
          ...steps.map(stepText => {
            const costIdx = stepText.indexOf(' Cost: ');
            const timeIdx = stepText.indexOf('. Time: ');
            if (costIdx !== -1 && timeIdx !== -1) {
              const actionPart = stepText.slice(0, costIdx);
              const costPart = stepText.slice(costIdx + 7, timeIdx);
              const timePart = stepText.slice(timeIdx + 8, stepText.length - 1);
              return el('li', {},
                el('strong', {}, actionPart),
                ` Cost: `,
                el('span', { class: 'cost' }, costPart),
                `. Time: `,
                timePart
              );
            }
            return el('li', {}, stepText);
          })
        )
      ),
      el('div', { style: 'margin-top: 1.5rem; text-align: right;' },
        el('button', { class: 'button primary', onclick: closeDetail }, 'Close')
      )
    );

    const shell = document.querySelector('.shell');
    if (shell) shell.appendChild(dialog);
  }

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.selectedSlug) {
      closeDetail();
    }
  });

  render();

})();
