// Mock data engine for PacificaScope
// Generates realistic perpetuals trading data for BTC-PERP, ETH-PERP, SOL-PERP

const MARKETS = [
  { symbol: 'BTC-PERP', basePrice: 73250, volatility: 0.02, oiBase: 2400000000, volume24h: 8500000000 },
  { symbol: 'ETH-PERP', basePrice: 3890, volatility: 0.025, oiBase: 980000000, volume24h: 4200000000 },
  { symbol: 'SOL-PERP', basePrice: 187.5, volatility: 0.035, oiBase: 420000000, volume24h: 1800000000 },
  { symbol: 'AVAX-PERP', basePrice: 42.8, volatility: 0.04, oiBase: 85000000, volume24h: 320000000 },
  { symbol: 'ARB-PERP', basePrice: 1.82, volatility: 0.045, oiBase: 62000000, volume24h: 210000000 },
  { symbol: 'DOGE-PERP', basePrice: 0.178, volatility: 0.05, oiBase: 48000000, volume24h: 180000000 },
];

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function gaussRand() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function generatePriceHistory(base, volatility, points = 100) {
  const prices = [];
  let price = base;
  const now = Date.now();
  for (let i = points - 1; i >= 0; i--) {
    price *= 1 + gaussRand() * volatility * 0.1;
    prices.push({
      time: now - i * 3600000,
      open: price * (1 + rand(-0.002, 0.002)),
      high: price * (1 + rand(0, 0.01)),
      low: price * (1 - rand(0, 0.01)),
      close: price,
      volume: rand(50000000, 200000000)
    });
  }
  return prices;
}

function generateFundingHistory(points = 48) {
  const history = [];
  const now = Date.now();
  let rate = rand(-0.0003, 0.0005);
  for (let i = points - 1; i >= 0; i--) {
    rate += gaussRand() * 0.00008;
    rate = Math.max(-0.001, Math.min(0.002, rate));
    history.push({
      time: now - i * 28800000, // 8h intervals
      rate,
      payment: rate * rand(800000, 2000000)
    });
  }
  return history;
}

function generateOIHistory(base, points = 100) {
  const history = [];
  const now = Date.now();
  let oi = base;
  for (let i = points - 1; i >= 0; i--) {
    oi *= 1 + gaussRand() * 0.015;
    oi = Math.max(base * 0.5, Math.min(base * 2, oi));
    history.push({
      time: now - i * 3600000,
      value: oi,
      longRatio: rand(0.42, 0.58)
    });
  }
  return history;
}

function generateLiquidations(basePrice) {
  const levels = [];
  const spread = basePrice * 0.15;
  for (let i = 0; i < 40; i++) {
    const priceDelta = (i - 20) * (spread / 20);
    const price = basePrice + priceDelta;
    const isAbove = price > basePrice;
    const distanceRatio = Math.abs(priceDelta) / spread;
    const intensity = Math.exp(-distanceRatio * 3) * rand(0.3, 1.0);
    levels.push({
      price,
      longLiq: isAbove ? rand(100000, 500000) * intensity : rand(500000, 5000000) * intensity,
      shortLiq: isAbove ? rand(500000, 5000000) * intensity : rand(100000, 500000) * intensity,
      total: 0
    });
    levels[levels.length - 1].total = levels[levels.length - 1].longLiq + levels[levels.length - 1].shortLiq;
  }
  return levels.sort((a, b) => a.price - b.price);
}

function generateWhaleActivity() {
  const actions = ['OPEN_LONG', 'OPEN_SHORT', 'CLOSE_LONG', 'CLOSE_SHORT', 'LIQUIDATED'];
  const whales = [];
  const now = Date.now();
  for (let i = 0; i < 25; i++) {
    const market = MARKETS[Math.floor(Math.random() * 3)];
    const action = actions[Math.floor(Math.random() * actions.length)];
    const size = rand(50000, 5000000);
    const isLiquidation = action === 'LIQUIDATED';
    whales.push({
      time: now - rand(0, 86400000),
      address: '0x' + Array.from({length: 8}, () => Math.floor(Math.random() * 16).toString(16)).join('') + '...',
      market: market.symbol,
      action,
      size,
      price: market.basePrice * (1 + rand(-0.01, 0.01)),
      leverage: isLiquidation ? rand(20, 100) : rand(2, 50),
      pnl: action.startsWith('CLOSE') ? rand(-200000, 500000) : null,
      isLiquidation
    });
  }
  return whales.sort((a, b) => b.time - a.time);
}

function generateSentiment() {
  const score = rand(20, 80);
  let label, color;
  if (score > 65) { label = 'Greedy'; color = '#22c55e'; }
  else if (score > 50) { label = 'Slightly Bullish'; color = '#86efac'; }
  else if (score > 40) { label = 'Neutral'; color = '#fbbf24'; }
  else if (score > 25) { label = 'Slightly Bearish'; color = '#fb923c'; }
  else { label = 'Fearful'; color = '#ef4444'; }

  return {
    score: Math.round(score),
    label,
    color,
    longShortRatio: rand(0.8, 1.4),
    oiChange24h: rand(-8, 12),
    volumeChange24h: rand(-15, 25),
    fundingTrend: rand(-0.0002, 0.0005),
    signals: [
      { name: 'Long/Short Ratio', value: rand(0.8, 1.4).toFixed(2), bullish: Math.random() > 0.4 },
      { name: 'OI Change 24h', value: (rand(-8, 12)).toFixed(1) + '%', bullish: Math.random() > 0.45 },
      { name: 'Funding Rate', value: (rand(-0.02, 0.08)).toFixed(3) + '%', bullish: Math.random() > 0.5 },
      { name: 'Volume Momentum', value: (rand(-15, 25)).toFixed(1) + '%', bullish: Math.random() > 0.4 },
      { name: 'Whale Activity', value: Math.random() > 0.5 ? 'Accumulating' : 'Distributing', bullish: Math.random() > 0.5 },
      { name: 'Liquidation Imbalance', value: (rand(0.3, 0.7) * 100).toFixed(0) + '% Longs', bullish: Math.random() > 0.5 },
    ]
  };
}

export function getMarketData() {
  return MARKETS.map(m => {
    const change = rand(-5, 5);
    const currentPrice = m.basePrice * (1 + change / 100);
    const fundingRate = rand(-0.03, 0.08);
    return {
      ...m,
      price: currentPrice,
      change24h: change,
      high24h: currentPrice * (1 + rand(0.01, 0.04)),
      low24h: currentPrice * (1 - rand(0.01, 0.04)),
      fundingRate,
      nextFunding: Date.now() + rand(0, 28800000),
      oiChange24h: rand(-10, 15),
      priceHistory: generatePriceHistory(m.basePrice, m.volatility),
      fundingHistory: generateFundingHistory(),
      oiHistory: generateOIHistory(m.oiBase),
      liquidations: generateLiquidations(currentPrice),
    };
  });
}

export function getWhaleActivity() {
  return generateWhaleActivity();
}

export function getSentiment() {
  return generateSentiment();
}

export function formatUSD(val) {
  if (val >= 1e9) return '$' + (val / 1e9).toFixed(2) + 'B';
  if (val >= 1e6) return '$' + (val / 1e6).toFixed(2) + 'M';
  if (val >= 1e3) return '$' + (val / 1e3).toFixed(1) + 'K';
  return '$' + val.toFixed(2);
}

export function formatPrice(val) {
  if (val >= 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toFixed(4);
  return val.toFixed(6);
}

export function formatPercent(val) {
  const sign = val >= 0 ? '+' : '';
  return sign + val.toFixed(2) + '%';
}

export function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

export function formatDate(ts) {
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export { MARKETS };
