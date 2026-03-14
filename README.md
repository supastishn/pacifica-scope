# PacificaScope — AI-Powered Perps Trading Analytics Dashboard

> Built for the **Pacifica Hackathon 2026** (Analytics & Data Track)

## Overview

PacificaScope is a real-time perpetuals trading analytics dashboard designed for the Pacifica ecosystem. It provides traders with comprehensive market intelligence including open interest analysis, funding rate monitoring, liquidation heatmaps, whale tracking, AI sentiment analysis, and position PnL calculations.

## Features

- **Market Overview**: Real-time price, volume, OI, and funding data across 6 perpetual markets
- **Open Interest Analysis**: Historical OI trends with long/short ratio tracking and cross-market comparison
- **Funding Rate Monitor**: 8-hour interval history, annualized rates, AI-predicted next funding, and all-market comparison table
- **Liquidation Heatmap**: Stacked visualization of long/short liquidation clusters by price level
- **Whale Tracker**: Live feed of large position openings, closings, and liquidations with PnL tracking
- **AI Sentiment Engine**: Composite fear/greed score from 6 on-chain signals (L/S ratio, OI change, funding trend, volume momentum, whale activity, liquidation imbalance)
- **PnL Calculator**: Position analyzer with leverage, entry price, liquidation price estimation, and ROE calculation

## Tech Stack

- **Svelte 5** (Runes: `$state`, `$derived`, `$effect`)
- **Vite** (Build tooling)
- **Chart.js 4** (All visualizations)
- **JetBrains Mono + Inter** (Typography)
- **Mock Data Engine** (Realistic perpetuals market simulation with Gaussian random walks)

## Quick Start

```bash
npm install
npm run dev     # Development server
npm run build   # Production build (outputs to dist/)
```

## Data Architecture

PacificaScope uses a sophisticated mock data engine that generates realistic perpetuals trading data:

- **Price History**: Gaussian random walks with per-market volatility profiles
- **Funding Rates**: Mean-reverting stochastic process at 8h intervals
- **Open Interest**: Bounded random walk with long/short ratio tracking
- **Liquidations**: Exponential decay from current price with directional clustering
- **Whale Activity**: Randomized large position events with realistic leverage and PnL distributions
- **AI Sentiment**: Composite score from 6 independent signal generators

Data auto-refreshes every 15 seconds.

## Integration with Pacifica

Designed for the Pacifica perpetuals DEX ecosystem. The mock data engine can be replaced with live Pacifica API calls:

- Replace `src/lib/data.js` exports with API fetch calls
- Connect to `test-app.pacifica.fi` testnet (code: "Pacifica")
- Python SDK available at `github.com/pacifica-fi/python-sdk`

## Deployment

Deployed at: **[riven-pacifica-scope.surge.sh](https://riven-pacifica-scope.surge.sh)**

## Hackathon Track

**Analytics & Data** — Innovation in perpetuals market analytics with AI-powered insights.

## License

MIT
