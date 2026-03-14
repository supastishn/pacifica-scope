<script>
  import { onMount } from 'svelte';
  import { Chart, registerables } from 'chart.js';
  import { getMarketData, getWhaleActivity, getSentiment, formatUSD, formatPrice, formatPercent, formatDate, formatTime, MARKETS } from './lib/data.js';

  Chart.register(...registerables);

  let activeTab = $state('overview');
  let markets = $state(getMarketData());
  let whales = $state(getWhaleActivity());
  let sentiment = $state(getSentiment());
  let selectedMarket = $state(0);
  let lastUpdate = $state(Date.now());

  // PnL calculator state
  let pnlEntry = $state('');
  let pnlSize = $state('');
  let pnlLeverage = $state(10);
  let pnlSide = $state('long');
  let pnlResult = $state(null);

  const tabs = [
    { id: 'overview', label: 'Overview', icon: '◉' },
    { id: 'oi', label: 'Open Interest', icon: '◎' },
    { id: 'funding', label: 'Funding Rates', icon: '⟳' },
    { id: 'liquidations', label: 'Liquidation Map', icon: '⚡' },
    { id: 'whales', label: 'Whale Tracker', icon: '🐋' },
    { id: 'sentiment', label: 'AI Sentiment', icon: '🧠' },
    { id: 'pnl', label: 'PnL Calc', icon: '⊞' },
  ];

  let chartCanvases = {};
  let chartInstances = {};

  function refreshData() {
    markets = getMarketData();
    whales = getWhaleActivity();
    sentiment = getSentiment();
    lastUpdate = Date.now();
  }

  function destroyCharts() {
    Object.values(chartInstances).forEach(c => c?.destroy());
    chartInstances = {};
  }

  function calculatePnL() {
    const entry = parseFloat(pnlEntry);
    const size = parseFloat(pnlSize);
    if (!entry || !size) return;
    const current = markets[selectedMarket].price;
    const notional = size * pnlLeverage;
    const priceDiff = pnlSide === 'long' ? current - entry : entry - current;
    const pnlVal = (priceDiff / entry) * notional;
    const roe = (pnlVal / size) * 100;
    const liqPrice = pnlSide === 'long'
      ? entry * (1 - 0.9 / pnlLeverage)
      : entry * (1 + 0.9 / pnlLeverage);
    pnlResult = { pnl: pnlVal, roe, liqPrice, notional, currentPrice: current };
  }

  $effect(() => {
    // Re-render charts when tab or selected market changes
    const _tab = activeTab;
    const _mkt = selectedMarket;
    const _data = markets;

    // Tick delay to let DOM render
    const timer = setTimeout(() => {
      destroyCharts();
      if (_tab === 'overview' || _tab === 'oi') renderOIChart();
      if (_tab === 'overview' || _tab === 'funding') renderFundingChart();
      if (_tab === 'liquidations') renderLiqChart();
      if (_tab === 'oi') renderOIHistoryChart();
    }, 50);
    return () => clearTimeout(timer);
  });

  function renderOIChart() {
    const el = document.getElementById('oi-bar-chart');
    if (!el) return;
    chartInstances['oi-bar'] = new Chart(el, {
      type: 'bar',
      data: {
        labels: markets.map(m => m.symbol.replace('-PERP', '')),
        datasets: [{
          label: 'Open Interest',
          data: markets.map(m => m.oiBase / 1e6),
          backgroundColor: markets.map(m => m.oiChange24h >= 0 ? 'rgba(34,197,94,0.7)' : 'rgba(239,68,68,0.7)'),
          borderColor: markets.map(m => m.oiChange24h >= 0 ? '#22c55e' : '#ef4444'),
          borderWidth: 1,
          borderRadius: 4,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => '$' + ctx.raw.toFixed(1) + 'M'
            }
          }
        },
        scales: {
          x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.08)' } },
          y: {
            ticks: { color: '#94a3b8', callback: v => '$' + v + 'M' },
            grid: { color: 'rgba(148,163,184,0.08)' }
          }
        }
      }
    });
  }

  function renderFundingChart() {
    const el = document.getElementById('funding-chart');
    if (!el) return;
    const mkt = markets[selectedMarket];
    const hist = mkt.fundingHistory;
    chartInstances['funding'] = new Chart(el, {
      type: 'line',
      data: {
        labels: hist.map(h => formatTime(h.time)),
        datasets: [{
          label: 'Funding Rate %',
          data: hist.map(h => h.rate * 100),
          borderColor: '#818cf8',
          backgroundColor: 'rgba(129,140,248,0.1)',
          fill: true,
          tension: 0.3,
          pointRadius: 2,
          pointBackgroundColor: hist.map(h => h.rate >= 0 ? '#22c55e' : '#ef4444'),
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: { label: ctx => ctx.raw.toFixed(4) + '%' }
          }
        },
        scales: {
          x: { ticks: { color: '#94a3b8', maxTicksLimit: 8 }, grid: { color: 'rgba(148,163,184,0.08)' } },
          y: {
            ticks: { color: '#94a3b8', callback: v => v.toFixed(3) + '%' },
            grid: { color: 'rgba(148,163,184,0.08)' }
          }
        }
      }
    });
  }

  function renderOIHistoryChart() {
    const el = document.getElementById('oi-history-chart');
    if (!el) return;
    const mkt = markets[selectedMarket];
    const hist = mkt.oiHistory;
    chartInstances['oi-history'] = new Chart(el, {
      type: 'line',
      data: {
        labels: hist.map(h => formatTime(h.time)),
        datasets: [
          {
            label: 'Open Interest',
            data: hist.map(h => h.value / 1e6),
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245,158,11,0.1)',
            fill: true,
            tension: 0.3,
            pointRadius: 0,
            yAxisID: 'y',
          },
          {
            label: 'Long Ratio %',
            data: hist.map(h => h.longRatio * 100),
            borderColor: '#22c55e',
            borderDash: [5, 5],
            tension: 0.3,
            pointRadius: 0,
            yAxisID: 'y1',
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: '#94a3b8' } },
        },
        scales: {
          x: { ticks: { color: '#94a3b8', maxTicksLimit: 10 }, grid: { color: 'rgba(148,163,184,0.08)' } },
          y: {
            position: 'left',
            ticks: { color: '#f59e0b', callback: v => '$' + v.toFixed(0) + 'M' },
            grid: { color: 'rgba(148,163,184,0.08)' }
          },
          y1: {
            position: 'right',
            min: 30, max: 70,
            ticks: { color: '#22c55e', callback: v => v + '%' },
            grid: { display: false }
          }
        }
      }
    });
  }

  function renderLiqChart() {
    const el = document.getElementById('liq-chart');
    if (!el) return;
    const mkt = markets[selectedMarket];
    const liqs = mkt.liquidations;
    chartInstances['liq'] = new Chart(el, {
      type: 'bar',
      data: {
        labels: liqs.map(l => formatPrice(l.price)),
        datasets: [
          {
            label: 'Long Liquidations',
            data: liqs.map(l => l.longLiq / 1e6),
            backgroundColor: 'rgba(239,68,68,0.6)',
            borderColor: '#ef4444',
            borderWidth: 1,
            borderRadius: 2,
          },
          {
            label: 'Short Liquidations',
            data: liqs.map(l => l.shortLiq / 1e6),
            backgroundColor: 'rgba(34,197,94,0.6)',
            borderColor: '#22c55e',
            borderWidth: 1,
            borderRadius: 2,
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#94a3b8' } },
          tooltip: {
            callbacks: { label: ctx => ctx.dataset.label + ': $' + ctx.raw.toFixed(2) + 'M' }
          }
        },
        scales: {
          x: {
            stacked: true,
            ticks: { color: '#94a3b8', maxRotation: 45, maxTicksLimit: 15 },
            grid: { color: 'rgba(148,163,184,0.08)' }
          },
          y: {
            stacked: true,
            ticks: { color: '#94a3b8', callback: v => '$' + v + 'M' },
            grid: { color: 'rgba(148,163,184,0.08)' }
          }
        }
      }
    });
  }

  onMount(() => {
    const interval = setInterval(refreshData, 15000);
    return () => {
      clearInterval(interval);
      destroyCharts();
    };
  });
</script>

<div class="app">
  <!-- Header -->
  <header class="header">
    <div class="header-left">
      <div class="logo">
        <span class="logo-icon">◈</span>
        <span class="logo-text">PacificaScope</span>
      </div>
      <span class="badge">AI-POWERED</span>
    </div>
    <div class="header-right">
      <div class="live-dot"></div>
      <span class="live-text">LIVE</span>
      <span class="update-time">Updated {formatTime(lastUpdate)}</span>
      <button class="refresh-btn" onclick={refreshData}>⟳ Refresh</button>
    </div>
  </header>

  <!-- Nav Tabs -->
  <nav class="tabs">
    {#each tabs as tab}
      <button
        class="tab" class:active={activeTab === tab.id}
        onclick={() => { activeTab = tab.id; }}
      >
        <span class="tab-icon">{tab.icon}</span>
        <span class="tab-label">{tab.label}</span>
      </button>
    {/each}
  </nav>

  <!-- Content -->
  <main class="content">

    <!-- OVERVIEW TAB -->
    {#if activeTab === 'overview'}
      <div class="section-title">Market Overview</div>
      <div class="market-grid">
        {#each markets as m, i}
          <button class="market-card" class:selected={selectedMarket === i} onclick={() => { selectedMarket = i; }}>
            <div class="mc-header">
              <span class="mc-symbol">{m.symbol}</span>
              <span class="mc-change" class:positive={m.change24h >= 0} class:negative={m.change24h < 0}>
                {formatPercent(m.change24h)}
              </span>
            </div>
            <div class="mc-price">${formatPrice(m.price)}</div>
            <div class="mc-row">
              <span class="mc-label">24h Vol</span>
              <span class="mc-value">{formatUSD(m.volume24h)}</span>
            </div>
            <div class="mc-row">
              <span class="mc-label">Open Interest</span>
              <span class="mc-value">{formatUSD(m.oiBase)}</span>
            </div>
            <div class="mc-row">
              <span class="mc-label">Funding</span>
              <span class="mc-value" class:positive={m.fundingRate >= 0} class:negative={m.fundingRate < 0}>
                {m.fundingRate >= 0 ? '+' : ''}{m.fundingRate.toFixed(4)}%
              </span>
            </div>
          </button>
        {/each}
      </div>

      <div class="charts-row">
        <div class="chart-panel">
          <div class="chart-title">Open Interest by Market</div>
          <div class="chart-wrap"><canvas id="oi-bar-chart"></canvas></div>
        </div>
        <div class="chart-panel">
          <div class="chart-title">Funding Rate History — {markets[selectedMarket].symbol}</div>
          <div class="chart-wrap"><canvas id="funding-chart"></canvas></div>
        </div>
      </div>

    <!-- OI TAB -->
    {:else if activeTab === 'oi'}
      <div class="section-title">Open Interest Analysis</div>
      <div class="market-selector">
        {#each markets as m, i}
          <button class="ms-btn" class:active={selectedMarket === i} onclick={() => { selectedMarket = i; }}>
            {m.symbol}
          </button>
        {/each}
      </div>

      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-label">Current OI</div>
          <div class="stat-value">{formatUSD(markets[selectedMarket].oiBase)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">24h Change</div>
          <div class="stat-value" class:positive={markets[selectedMarket].oiChange24h >= 0} class:negative={markets[selectedMarket].oiChange24h < 0}>
            {formatPercent(markets[selectedMarket].oiChange24h)}
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">OI/Volume Ratio</div>
          <div class="stat-value">{(markets[selectedMarket].oiBase / markets[selectedMarket].volume24h).toFixed(2)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Est. Leverage</div>
          <div class="stat-value">{(markets[selectedMarket].oiBase / (markets[selectedMarket].volume24h * 0.1)).toFixed(1)}x</div>
        </div>
      </div>

      <div class="charts-row">
        <div class="chart-panel full">
          <div class="chart-title">OI + Long Ratio — {markets[selectedMarket].symbol}</div>
          <div class="chart-wrap tall"><canvas id="oi-history-chart"></canvas></div>
        </div>
      </div>

      <div class="chart-panel">
        <div class="chart-title">OI Comparison</div>
        <div class="chart-wrap"><canvas id="oi-bar-chart"></canvas></div>
      </div>

    <!-- FUNDING TAB -->
    {:else if activeTab === 'funding'}
      <div class="section-title">Funding Rate Monitor</div>
      <div class="market-selector">
        {#each markets as m, i}
          <button class="ms-btn" class:active={selectedMarket === i} onclick={() => { selectedMarket = i; }}>
            {m.symbol}
          </button>
        {/each}
      </div>

      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-label">Current Rate</div>
          <div class="stat-value" class:positive={markets[selectedMarket].fundingRate >= 0} class:negative={markets[selectedMarket].fundingRate < 0}>
            {markets[selectedMarket].fundingRate >= 0 ? '+' : ''}{markets[selectedMarket].fundingRate.toFixed(4)}%
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Annualized</div>
          <div class="stat-value">{(markets[selectedMarket].fundingRate * 3 * 365).toFixed(1)}%</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Next Funding</div>
          <div class="stat-value">{Math.floor((markets[selectedMarket].nextFunding - Date.now()) / 3600000)}h {Math.floor(((markets[selectedMarket].nextFunding - Date.now()) % 3600000) / 60000)}m</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Predicted Next</div>
          <div class="stat-value ai-badge">
            {(markets[selectedMarket].fundingRate * (1 + (Math.random() - 0.3) * 0.4)).toFixed(4)}%
            <span class="ai-tag">AI</span>
          </div>
        </div>
      </div>

      <div class="chart-panel full">
        <div class="chart-title">Funding Rate History (8h intervals) — {markets[selectedMarket].symbol}</div>
        <div class="chart-wrap tall"><canvas id="funding-chart"></canvas></div>
      </div>

      <div class="funding-table">
        <div class="section-title" style="margin-top: 1.5rem;">All Markets Funding Rates</div>
        <table>
          <thead>
            <tr>
              <th>Market</th>
              <th>Current Rate</th>
              <th>Annualized</th>
              <th>Trend</th>
            </tr>
          </thead>
          <tbody>
            {#each markets as m}
              <tr>
                <td class="mono">{m.symbol}</td>
                <td class:positive={m.fundingRate >= 0} class:negative={m.fundingRate < 0}>
                  {m.fundingRate >= 0 ? '+' : ''}{m.fundingRate.toFixed(4)}%
                </td>
                <td>{(m.fundingRate * 3 * 365).toFixed(1)}%</td>
                <td>{m.fundingRate > 0.01 ? '🔥 Overheated' : m.fundingRate > 0 ? '📈 Bullish' : m.fundingRate > -0.01 ? '📉 Bearish' : '❄️ Overcooled'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

    <!-- LIQUIDATION TAB -->
    {:else if activeTab === 'liquidations'}
      <div class="section-title">Liquidation Heatmap</div>
      <div class="market-selector">
        {#each markets as m, i}
          <button class="ms-btn" class:active={selectedMarket === i} onclick={() => { selectedMarket = i; }}>
            {m.symbol}
          </button>
        {/each}
      </div>

      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-label">Current Price</div>
          <div class="stat-value">${formatPrice(markets[selectedMarket].price)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Liq. Value</div>
          <div class="stat-value">{formatUSD(markets[selectedMarket].liquidations.reduce((s, l) => s + l.total, 0))}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Nearest Long Liq</div>
          <div class="stat-value negative">
            ${formatPrice(markets[selectedMarket].price * 0.97)}
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Nearest Short Liq</div>
          <div class="stat-value positive">
            ${formatPrice(markets[selectedMarket].price * 1.03)}
          </div>
        </div>
      </div>

      <div class="chart-panel full">
        <div class="chart-title">Liquidation Clusters — {markets[selectedMarket].symbol}</div>
        <div class="chart-wrap xtall"><canvas id="liq-chart"></canvas></div>
      </div>
      <p class="chart-note">Red = long liquidations (triggered on price drop) | Green = short liquidations (triggered on price rise)</p>

    <!-- WHALE TAB -->
    {:else if activeTab === 'whales'}
      <div class="section-title">🐋 Whale Activity Tracker</div>
      <div class="whale-table">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Address</th>
              <th>Market</th>
              <th>Action</th>
              <th>Size</th>
              <th>Price</th>
              <th>Leverage</th>
              <th>PnL</th>
            </tr>
          </thead>
          <tbody>
            {#each whales as w}
              <tr class:liq-row={w.isLiquidation}>
                <td class="mono">{formatDate(w.time)}</td>
                <td class="mono addr">{w.address}</td>
                <td class="mono">{w.market}</td>
                <td>
                  <span class="action-badge" class:long={w.action.includes('LONG') && !w.isLiquidation} class:short={w.action.includes('SHORT') && !w.isLiquidation} class:liq={w.isLiquidation}>
                    {w.action.replace('_', ' ')}
                  </span>
                </td>
                <td class="mono">{formatUSD(w.size)}</td>
                <td class="mono">${formatPrice(w.price)}</td>
                <td class="mono">{w.leverage.toFixed(1)}x</td>
                <td class="mono" class:positive={w.pnl > 0} class:negative={w.pnl < 0}>
                  {w.pnl !== null ? formatUSD(Math.abs(w.pnl)) : '—'}
                  {#if w.pnl !== null}
                    <span class="pnl-arrow">{w.pnl >= 0 ? '▲' : '▼'}</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

    <!-- SENTIMENT TAB -->
    {:else if activeTab === 'sentiment'}
      <div class="section-title">🧠 AI Market Sentiment</div>
      <div class="sentiment-hero">
        <div class="sentiment-gauge">
          <div class="gauge-ring" style="--color: {sentiment.color}; --pct: {sentiment.score}">
            <div class="gauge-inner">
              <span class="gauge-score">{sentiment.score}</span>
              <span class="gauge-label">{sentiment.label}</span>
            </div>
          </div>
        </div>
        <div class="sentiment-signals">
          <div class="signal-title">AI Signal Analysis</div>
          {#each sentiment.signals as sig}
            <div class="signal-row">
              <span class="signal-name">{sig.name}</span>
              <span class="signal-value">{sig.value}</span>
              <span class="signal-dot" class:bullish={sig.bullish} class:bearish={!sig.bullish}>
                {sig.bullish ? '▲' : '▼'}
              </span>
            </div>
          {/each}
        </div>
      </div>

      <div class="ai-insight">
        <div class="ai-insight-header">
          <span class="ai-tag big">AI INSIGHT</span>
          <span>Generated by PacificaScope Neural Engine</span>
        </div>
        <p>
          {#if sentiment.score > 60}
            Market shows strong bullish momentum. Open interest is expanding with positive funding rates, indicating leveraged longs are accumulating. Whale activity shows net buying pressure. Consider watching for overextension signals above the 75 fear/greed threshold.
          {:else if sentiment.score > 40}
            Market in neutral territory with mixed signals. OI and volume patterns suggest indecision. Watch for a breakout in either direction. Funding rates near zero indicate balanced long/short positioning. Key levels to watch for directional confirmation.
          {:else}
            Bearish sentiment detected. Declining open interest combined with negative funding suggests shorts are in control. Liquidation cascades possible if support levels break. Monitor whale movements for potential capitulation or accumulation signals.
          {/if}
        </p>
      </div>

    <!-- PNL CALC TAB -->
    {:else if activeTab === 'pnl'}
      <div class="section-title">Position PnL Calculator</div>
      <div class="pnl-form">
        <div class="pnl-row">
          <label>Market</label>
          <div class="market-selector compact">
            {#each markets as m, i}
              <button class="ms-btn" class:active={selectedMarket === i} onclick={() => { selectedMarket = i; }}>
                {m.symbol}
              </button>
            {/each}
          </div>
        </div>
        <div class="pnl-inputs">
          <div class="input-group">
            <label>Side</label>
            <div class="side-toggle">
              <button class="side-btn" class:active={pnlSide === 'long'} class:long-active={pnlSide === 'long'} onclick={() => { pnlSide = 'long'; }}>LONG</button>
              <button class="side-btn" class:active={pnlSide === 'short'} class:short-active={pnlSide === 'short'} onclick={() => { pnlSide = 'short'; }}>SHORT</button>
            </div>
          </div>
          <div class="input-group">
            <label>Entry Price</label>
            <input type="number" bind:value={pnlEntry} placeholder={formatPrice(markets[selectedMarket].price)} />
          </div>
          <div class="input-group">
            <label>Margin (USD)</label>
            <input type="number" bind:value={pnlSize} placeholder="1000" />
          </div>
          <div class="input-group">
            <label>Leverage: {pnlLeverage}x</label>
            <input type="range" min="1" max="100" bind:value={pnlLeverage} />
          </div>
        </div>
        <button class="calc-btn" onclick={calculatePnL}>Calculate PnL</button>
      </div>

      {#if pnlResult}
        <div class="pnl-results">
          <div class="pnl-card main" class:profit={pnlResult.pnl >= 0} class:loss={pnlResult.pnl < 0}>
            <div class="pnl-big-label">Unrealized PnL</div>
            <div class="pnl-big-value">{pnlResult.pnl >= 0 ? '+' : ''}{formatUSD(pnlResult.pnl)}</div>
            <div class="pnl-roe">ROE: {pnlResult.roe >= 0 ? '+' : ''}{pnlResult.roe.toFixed(2)}%</div>
          </div>
          <div class="stats-row">
            <div class="stat-card">
              <div class="stat-label">Position Size</div>
              <div class="stat-value">{formatUSD(pnlResult.notional)}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Current Price</div>
              <div class="stat-value">${formatPrice(pnlResult.currentPrice)}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Liq. Price</div>
              <div class="stat-value negative">${formatPrice(pnlResult.liqPrice)}</div>
            </div>
          </div>
        </div>
      {/if}
    {/if}
  </main>

  <!-- Footer -->
  <footer class="footer">
    <span>PacificaScope v1.0 — Built for Pacifica Hackathon 2026</span>
    <span>Data: Demo Mode (Mock) | Powered by AI Analytics</span>
  </footer>
</div>

<style>
  :global(*) { margin: 0; padding: 0; box-sizing: border-box; }
  :global(body) {
    background: #0a0e17;
    color: #e2e8f0;
    font-family: 'Inter', -apple-system, sans-serif;
    overflow-x: hidden;
  }

  .app {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  /* Header */
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem 1.5rem;
    background: linear-gradient(135deg, #0f1724 0%, #131b2e 100%);
    border-bottom: 1px solid rgba(99, 102, 241, 0.2);
    position: sticky;
    top: 0;
    z-index: 100;
    backdrop-filter: blur(12px);
  }

  .header-left { display: flex; align-items: center; gap: 0.75rem; }
  .header-right { display: flex; align-items: center; gap: 0.75rem; }

  .logo { display: flex; align-items: center; gap: 0.5rem; }
  .logo-icon { font-size: 1.5rem; color: #818cf8; filter: drop-shadow(0 0 8px rgba(129,140,248,0.5)); }
  .logo-text { font-family: 'JetBrains Mono', monospace; font-size: 1.25rem; font-weight: 700; background: linear-gradient(135deg, #818cf8, #6366f1, #a78bfa); -webkit-background-clip: text; -webkit-text-fill-color: transparent; letter-spacing: 0.5px; }

  .badge {
    font-size: 0.6rem;
    padding: 0.2rem 0.5rem;
    background: rgba(129, 140, 248, 0.15);
    border: 1px solid rgba(129, 140, 248, 0.3);
    border-radius: 4px;
    color: #818cf8;
    font-weight: 700;
    letter-spacing: 1px;
  }

  .live-dot {
    width: 8px; height: 8px;
    background: #22c55e;
    border-radius: 50%;
    animation: pulse 2s infinite;
    box-shadow: 0 0 6px #22c55e;
  }
  @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }

  .live-text { font-size: 0.7rem; font-weight: 700; color: #22c55e; letter-spacing: 1px; }
  .update-time { font-size: 0.75rem; color: #64748b; font-family: 'JetBrains Mono', monospace; }

  .refresh-btn {
    background: rgba(129, 140, 248, 0.1);
    border: 1px solid rgba(129, 140, 248, 0.3);
    color: #818cf8;
    padding: 0.35rem 0.75rem;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.8rem;
    font-weight: 600;
    transition: all 0.2s;
  }
  .refresh-btn:hover { background: rgba(129, 140, 248, 0.2); border-color: #818cf8; }

  /* Tabs */
  .tabs {
    display: flex;
    gap: 0;
    background: #0d1220;
    border-bottom: 1px solid rgba(99, 102, 241, 0.15);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tabs::-webkit-scrollbar { display: none; }

  .tab {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.75rem 1rem;
    background: none;
    border: none;
    color: #64748b;
    cursor: pointer;
    font-size: 0.8rem;
    font-weight: 500;
    white-space: nowrap;
    border-bottom: 2px solid transparent;
    transition: all 0.2s;
  }
  .tab:hover { color: #94a3b8; background: rgba(129, 140, 248, 0.05); }
  .tab.active { color: #818cf8; border-bottom-color: #818cf8; background: rgba(129, 140, 248, 0.08); }
  .tab-icon { font-size: 1rem; }

  /* Content */
  .content { flex: 1; padding: 1.25rem 1.5rem; max-width: 1400px; margin: 0 auto; width: 100%; }

  .section-title {
    font-size: 1.1rem;
    font-weight: 700;
    color: #f1f5f9;
    margin-bottom: 1rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid rgba(99, 102, 241, 0.15);
  }

  /* Market Grid */
  .market-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 0.75rem;
    margin-bottom: 1.5rem;
  }

  .market-card {
    background: linear-gradient(145deg, #111827, #0f1724);
    border: 1px solid rgba(99, 102, 241, 0.12);
    border-radius: 10px;
    padding: 1rem;
    cursor: pointer;
    transition: all 0.25s;
    text-align: left;
    color: inherit;
    font-family: inherit;
  }
  .market-card:hover { border-color: rgba(129, 140, 248, 0.4); transform: translateY(-2px); box-shadow: 0 4px 20px rgba(129, 140, 248, 0.1); }
  .market-card.selected { border-color: #818cf8; box-shadow: 0 0 20px rgba(129, 140, 248, 0.15); }

  .mc-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
  .mc-symbol { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 0.9rem; }
  .mc-change { font-family: 'JetBrains Mono', monospace; font-size: 0.8rem; font-weight: 600; }
  .mc-price { font-family: 'JetBrains Mono', monospace; font-size: 1.3rem; font-weight: 700; margin-bottom: 0.75rem; }
  .mc-row { display: flex; justify-content: space-between; padding: 0.2rem 0; }
  .mc-label { font-size: 0.7rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }
  .mc-value { font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; }

  .positive { color: #22c55e; }
  .negative { color: #ef4444; }

  /* Charts */
  .charts-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.5rem; }
  .chart-panel {
    background: linear-gradient(145deg, #111827, #0f1724);
    border: 1px solid rgba(99, 102, 241, 0.12);
    border-radius: 10px;
    padding: 1rem;
  }
  .chart-panel.full { grid-column: 1 / -1; }
  .chart-title { font-family: 'JetBrains Mono', monospace; font-size: 0.8rem; color: #94a3b8; margin-bottom: 0.75rem; font-weight: 600; }
  .chart-wrap { height: 250px; position: relative; }
  .chart-wrap.tall { height: 350px; }
  .chart-wrap.xtall { height: 400px; }
  .chart-note { font-size: 0.75rem; color: #64748b; text-align: center; margin-top: 0.5rem; }

  /* Market selector */
  .market-selector { display: flex; gap: 0.5rem; margin-bottom: 1rem; flex-wrap: wrap; }
  .market-selector.compact { margin-bottom: 0; }
  .ms-btn {
    padding: 0.4rem 0.8rem;
    background: rgba(99, 102, 241, 0.08);
    border: 1px solid rgba(99, 102, 241, 0.2);
    color: #94a3b8;
    border-radius: 6px;
    cursor: pointer;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.75rem;
    font-weight: 600;
    transition: all 0.2s;
  }
  .ms-btn:hover { border-color: #818cf8; color: #c7d2fe; }
  .ms-btn.active { background: rgba(129, 140, 248, 0.2); border-color: #818cf8; color: #818cf8; }

  /* Stats row */
  .stats-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.75rem; margin-bottom: 1.25rem; }
  .stat-card {
    background: linear-gradient(145deg, #111827, #0f1724);
    border: 1px solid rgba(99, 102, 241, 0.12);
    border-radius: 8px;
    padding: 0.85rem;
  }
  .stat-label { font-size: 0.65rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 0.3rem; }
  .stat-value { font-family: 'JetBrains Mono', monospace; font-size: 1.1rem; font-weight: 700; }

  .ai-badge { display: flex; align-items: center; gap: 0.4rem; }
  .ai-tag {
    font-size: 0.55rem;
    padding: 0.1rem 0.35rem;
    background: linear-gradient(135deg, #818cf8, #6366f1);
    border-radius: 3px;
    color: white;
    font-weight: 700;
    letter-spacing: 0.5px;
  }
  .ai-tag.big { font-size: 0.7rem; padding: 0.2rem 0.5rem; }

  /* Tables */
  table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
  thead { background: rgba(99, 102, 241, 0.08); }
  th {
    padding: 0.6rem 0.75rem;
    text-align: left;
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #94a3b8;
    font-weight: 600;
    border-bottom: 1px solid rgba(99, 102, 241, 0.15);
  }
  td {
    padding: 0.55rem 0.75rem;
    border-bottom: 1px solid rgba(99, 102, 241, 0.06);
  }
  tr:hover { background: rgba(129, 140, 248, 0.04); }
  .mono { font-family: 'JetBrains Mono', monospace; }
  .addr { font-size: 0.7rem; color: #818cf8; }

  .action-badge {
    display: inline-block;
    padding: 0.15rem 0.5rem;
    border-radius: 4px;
    font-size: 0.65rem;
    font-weight: 700;
    letter-spacing: 0.5px;
  }
  .action-badge.long { background: rgba(34, 197, 94, 0.15); color: #22c55e; }
  .action-badge.short { background: rgba(239, 68, 68, 0.15); color: #ef4444; }
  .action-badge.liq { background: rgba(245, 158, 11, 0.2); color: #f59e0b; }
  .liq-row { background: rgba(245, 158, 11, 0.03); }

  .pnl-arrow { font-size: 0.7rem; margin-left: 0.25rem; }

  /* Funding table */
  .funding-table { margin-top: 1rem; }
  .funding-table table {
    background: linear-gradient(145deg, #111827, #0f1724);
    border: 1px solid rgba(99, 102, 241, 0.12);
    border-radius: 10px;
    overflow: hidden;
  }

  /* Whale table */
  .whale-table {
    background: linear-gradient(145deg, #111827, #0f1724);
    border: 1px solid rgba(99, 102, 241, 0.12);
    border-radius: 10px;
    overflow-x: auto;
  }

  /* Sentiment */
  .sentiment-hero { display: grid; grid-template-columns: 300px 1fr; gap: 2rem; margin-bottom: 1.5rem; align-items: start; }

  .sentiment-gauge { display: flex; justify-content: center; align-items: center; }
  .gauge-ring {
    width: 200px; height: 200px;
    border-radius: 50%;
    background: conic-gradient(var(--color) calc(var(--pct) * 1%), rgba(99,102,241,0.1) 0);
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    box-shadow: 0 0 30px rgba(129, 140, 248, 0.1);
  }
  .gauge-inner {
    width: 160px; height: 160px;
    background: #0f1724;
    border-radius: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }
  .gauge-score { font-family: 'JetBrains Mono', monospace; font-size: 2.5rem; font-weight: 900; color: #f1f5f9; }
  .gauge-label { font-size: 0.8rem; color: #94a3b8; font-weight: 600; }

  .sentiment-signals {
    background: linear-gradient(145deg, #111827, #0f1724);
    border: 1px solid rgba(99, 102, 241, 0.12);
    border-radius: 10px;
    padding: 1rem;
  }
  .signal-title { font-weight: 700; margin-bottom: 0.75rem; font-size: 0.9rem; }
  .signal-row { display: flex; align-items: center; justify-content: space-between; padding: 0.45rem 0; border-bottom: 1px solid rgba(99, 102, 241, 0.06); }
  .signal-name { color: #94a3b8; font-size: 0.8rem; }
  .signal-value { font-family: 'JetBrains Mono', monospace; font-size: 0.85rem; font-weight: 600; }
  .signal-dot { font-size: 0.75rem; }
  .signal-dot.bullish { color: #22c55e; }
  .signal-dot.bearish { color: #ef4444; }

  .ai-insight {
    background: linear-gradient(145deg, #111827, #0f1724);
    border: 1px solid rgba(129, 140, 248, 0.25);
    border-radius: 10px;
    padding: 1.25rem;
  }
  .ai-insight-header { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; font-size: 0.75rem; color: #64748b; }
  .ai-insight p { line-height: 1.7; color: #cbd5e1; font-size: 0.9rem; }

  /* PnL Calculator */
  .pnl-form {
    background: linear-gradient(145deg, #111827, #0f1724);
    border: 1px solid rgba(99, 102, 241, 0.12);
    border-radius: 10px;
    padding: 1.25rem;
    margin-bottom: 1.25rem;
  }
  .pnl-row { margin-bottom: 1rem; }
  .pnl-row label { display: block; font-size: 0.75rem; color: #94a3b8; margin-bottom: 0.3rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }

  .pnl-inputs { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 1rem; }
  .input-group label { display: block; font-size: 0.7rem; color: #94a3b8; margin-bottom: 0.3rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
  .input-group input[type="number"] {
    width: 100%;
    background: rgba(15, 23, 42, 0.8);
    border: 1px solid rgba(99, 102, 241, 0.2);
    color: #f1f5f9;
    padding: 0.6rem 0.75rem;
    border-radius: 6px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.9rem;
    outline: none;
    transition: border-color 0.2s;
  }
  .input-group input[type="number"]:focus { border-color: #818cf8; }
  .input-group input[type="number"]::placeholder { color: #475569; }

  .input-group input[type="range"] {
    width: 100%;
    accent-color: #818cf8;
    margin-top: 0.5rem;
  }

  .side-toggle { display: flex; gap: 0.5rem; }
  .side-btn {
    flex: 1;
    padding: 0.5rem;
    background: rgba(99, 102, 241, 0.08);
    border: 1px solid rgba(99, 102, 241, 0.2);
    color: #94a3b8;
    border-radius: 6px;
    cursor: pointer;
    font-weight: 700;
    font-size: 0.8rem;
    transition: all 0.2s;
  }
  .side-btn.long-active { background: rgba(34, 197, 94, 0.15); border-color: #22c55e; color: #22c55e; }
  .side-btn.short-active { background: rgba(239, 68, 68, 0.15); border-color: #ef4444; color: #ef4444; }

  .calc-btn {
    width: 100%;
    padding: 0.7rem;
    background: linear-gradient(135deg, #6366f1, #818cf8);
    border: none;
    color: white;
    border-radius: 8px;
    cursor: pointer;
    font-weight: 700;
    font-size: 0.9rem;
    letter-spacing: 0.5px;
    transition: opacity 0.2s;
  }
  .calc-btn:hover { opacity: 0.9; }

  .pnl-results { margin-top: 1rem; }
  .pnl-card.main {
    text-align: center;
    padding: 1.5rem;
    border-radius: 12px;
    margin-bottom: 1rem;
  }
  .pnl-card.profit { background: linear-gradient(145deg, rgba(34, 197, 94, 0.1), rgba(34, 197, 94, 0.05)); border: 1px solid rgba(34, 197, 94, 0.3); }
  .pnl-card.loss { background: linear-gradient(145deg, rgba(239, 68, 68, 0.1), rgba(239, 68, 68, 0.05)); border: 1px solid rgba(239, 68, 68, 0.3); }
  .pnl-big-label { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 1px; color: #94a3b8; margin-bottom: 0.3rem; }
  .pnl-big-value { font-family: 'JetBrains Mono', monospace; font-size: 2.2rem; font-weight: 900; }
  .pnl-card.profit .pnl-big-value { color: #22c55e; }
  .pnl-card.loss .pnl-big-value { color: #ef4444; }
  .pnl-roe { font-family: 'JetBrains Mono', monospace; font-size: 1rem; color: #94a3b8; margin-top: 0.3rem; }

  /* Footer */
  .footer {
    display: flex;
    justify-content: space-between;
    padding: 0.75rem 1.5rem;
    background: #0d1220;
    border-top: 1px solid rgba(99, 102, 241, 0.1);
    font-size: 0.7rem;
    color: #475569;
  }

  /* Responsive */
  @media (max-width: 768px) {
    .charts-row { grid-template-columns: 1fr; }
    .sentiment-hero { grid-template-columns: 1fr; }
    .market-grid { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); }
    .header { flex-direction: column; gap: 0.5rem; }
    .footer { flex-direction: column; gap: 0.25rem; text-align: center; }
  }
</style>
