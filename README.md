[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/batikcandiburung-glitch/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/batikcandiburung-glitch/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

[![make.fun Bounty](https://img.shields.io/badge/make.fun-Bounty-blue)](https://make.fun)

Token Launch Radar is a comprehensive pre-token protocol valuation and ranking platform designed to discover, evaluate, and rank high-potential decentralized finance protocols prior to their token generation events.

## Overview

The platform models the implied token value of pre-token protocols by benchmarking their Total Value Locked (TVL) against category-specific tokened protocols, adjusted for growth momentum and maturity.

## Valuation Model

Implied value is calculated using the formula:

$$\text{Implied Value} = \text{TVL} \times \text{Category Multiple} \times \text{Growth Multiplier} \times \text{Maturity Multiplier}$$

- **Category Multiple**: The median market cap-to-TVL ratio of tokened protocols within the same category from the snapshot (clamped between 0.05 and 3.0).
- **Growth Multiplier**: Scaled by 7-day TVL percentage change (bounded between -60% and +120%).
- **Maturity Multiplier**: Scaled by protocol age relative to 3 years.

## Board & Watchlist

- **Watchlist**: 40 curated protocols serving as the strict floor.
- **Early Pre-Token Rows**: Up to 160 early-stage protocols ranked by implied valuation below the watchlist floor.
- **Live Token Section**: Separate tracking for established protocols with active tokens.
- **Farm Plans**: Every protocol features a tailored 6-step participation and action plan.

## Running the Radar

To build the radar output and dashboard assets using the official competition kit snapshot:

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts --input ~/workspace/makefun/kit-radar-01/token-radar-01-kit/input/snapshot.json
```

## Architecture

- Pure TypeScript / Node 22 standard library implementation with zero external dependencies.
- Static zero-network web dashboard for instantaneous reporting.
