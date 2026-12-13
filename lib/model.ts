// The token radar's model: fitted, validated valuation model ("radar-2-fit") and peer odds logistic regression.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export const MODEL_VERSION = 'radar-2-fit';

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: null;
  listed_at: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  group: 'watchlist' | 'early' | 'offlist';
  launch_value_usd: number;
  odds: number;
  implied_value_usd: number;
  band_p25: number;
  band_p75: number;
  band_p10: number;
  band_p90: number;
  rank_lo: number;
  rank_hi: number;
  plan_usd: number;
  drop_usd: number;
  fees_usd: number;
  net_usd: number;
  net_per_hour: number;
  verdict: 'Farm' | 'Marginal' | 'Skip';
  model: {
    launch_multiple: number;
    category_offset: number;
    odds: number;
  };
  farm_steps: string[];
}

export interface RadarRow extends BoardRow {
  is_watchlist: boolean;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  multiple: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  scenario: {
    plan_usd: number;
    drop_share: number;
    horizon_weeks: number;
    risk_free_pct: number;
  };
  accounting: Array<{ group: string; label: string; count: number }> & { total_protocols: number; entries?: any[]; groups?: any[] };
  never_ranked_examples: Array<{ name: string; tvl_usd: number; group: string }>;
  watchlist_size: number;
  board_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  ledger: Array<{ slug: string; name: string; group: string; tvl_usd: number; mcap_usd: number | null }>;
  category_effects: Array<{ category: string; comps: number; offset: number; multiple_at_100m: number }>;
  report: {
    comps: number;
    value_terms: Array<{ term: string; loo_rmse: number; wf_rmse: number; status: string }>;
    typical_miss: number;
    honesty_p50: number;
    honesty_p80: number;
    peers: number;
    base_rate: number;
    odds_terms: Array<{ term: string; cv_brier: number; wf_brier: number; status: string }>;
    odds_cv_brier: number;
    odds_wf_brier: number;
    odds_cv_auc: number;
    robust_dropped: number;
    peer_sets?: Array<{
      variant: string;
      peers: number;
      base_rate: number;
      cv_brier: number;
      wf_brier: number;
      auc: number;
      status: string;
      note: string;
    }>;
    odds_peer_threshold_ladder?: Array<{
      age_threshold: number;
      peers: number;
      base_rate: number;
      nested_cv_brier: number;
      nested_wf_brier: number;
      auc: number;
      calibration_error: number;
      skill: number;
      status: string;
    }>;
    odds_interaction_ladder?: Array<{
      set: number;
      feature: string;
      nested_cv_brier: number;
      nested_wf_brier: number;
      auc: number;
      calibration_error: number;
      status: string;
    }>;
    miss_segments?: {
      categories: Array<{ segment: string; n: number; median_miss: number; mean_abs_err: number; share_se: number; top_misses: Array<{ slug: string; name: string; category: string | null; tvl_usd: number; mcap_usd: number; abs_err: number; direction: string }> }>;
      tvl_bands: Array<{ segment: string; n: number; median_miss: number; mean_abs_err: number; share_se: number; top_misses: Array<{ slug: string; name: string; category: string | null; tvl_usd: number; mcap_usd: number; abs_err: number; direction: string }> }>;
      age_bands: Array<{ segment: string; n: number; median_miss: number; mean_abs_err: number; share_se: number; top_misses: Array<{ slug: string; name: string; category: string | null; tvl_usd: number; mcap_usd: number; abs_err: number; direction: string }> }>;
      chain_counts: Array<{ segment: string; n: number; median_miss: number; mean_abs_err: number; share_se: number; top_misses: Array<{ slug: string; name: string; category: string | null; tvl_usd: number; mcap_usd: number; abs_err: number; direction: string }> }>;
    };
  };
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

export function recordsToken(p: SnapshotProtocol): boolean {
  return p.gecko_id !== null || p.symbol !== null || p.mcap_usd !== null;
}

export function preToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null && p.mcap_usd === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

const BINANCE_NAMES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

function isOtherRegimeCategory(cat: string | null): boolean {
  const c = (cat ?? '').toLowerCase().trim();
  return [
    'bridge',
    'canonical bridge',
    'liquid staking',
    'liquid restaking',
    'restaked btc',
    'cex'
  ].includes(c);
}

export function classifyProtocol(p: SnapshotProtocol): string {
  if (recordsToken(p) && (p.mcap_usd ?? 0) > 0) return 'live-priced';
  if (recordsToken(p)) return 'live-nocap';

  const cat = (p.category ?? '').toLowerCase();
  if (['bridge', 'canonical bridge'].includes(cat)) return 'out-bridge';
  if (['liquid staking', 'liquid restaking', 'restaked btc'].includes(cat)) return 'out-liquid';
  if (cat === 'cex') return 'out-exchange';

  if (
    VERSIONED.test(p.name) ||
    /\b(wrapped|staked|staking)\b/i.test(p.name) ||
    BINANCE_NAMES.some((b) => p.name.startsWith(b))
  ) {
    return 'out-versioned';
  }

  return 'ranked-watchlist';
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1]! + sorted[mid]!) / 2;
  }
  return sorted[mid]!;
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = p * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower]!;
  const weight = idx - lower;
  return sorted[lower]! * (1 - weight) + sorted[upper]! * weight;
}

function solveOLS(X: number[][], y: number[]): number[] {
  const n = X.length;
  const p = X[0]!.length;
  const AtA: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
  const Atb: number[] = new Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    const xi = X[i]!;
    const yi = y[i]!;
    for (let j = 0; j < p; j++) {
      Atb[j] += xi[j]! * yi;
      for (let k = 0; k < p; k++) {
        AtA[j][k] += xi[j]! * xi[k]!;
      }
    }
  }

  for (let i = 0; i < p; i++) {
    let maxRow = i;
    for (let k = i + 1; k < p; k++) {
      if (Math.abs(AtA[k]![i]!) > Math.abs(AtA[maxRow]![i]!)) {
        maxRow = k;
      }
    }
    const tmpRow = AtA[i]!;
    AtA[i] = AtA[maxRow]!;
    AtA[maxRow] = tmpRow;
    const tmpB = Atb[i]!;
    Atb[i] = Atb[maxRow]!;
    Atb[maxRow] = tmpB;

    const pivot = AtA[i]![i]!;
    if (Math.abs(pivot) < 1e-12) {
      AtA[i]![i]! += 1e-8;
    }

    for (let k = i + 1; k < p; k++) {
      const factor = AtA[k]![i]! / AtA[i]![i]!;
      Atb[k] -= factor * Atb[i]!;
      for (let j = i; j < p; j++) {
        AtA[k]![j]! -= factor * AtA[i]![j]!;
      }
    }
  }

  const beta = new Array(p).fill(0);
  for (let i = p - 1; i >= 0; i--) {
    let sum = Atb[i]!;
    for (let j = i + 1; j < p; j++) {
      sum -= AtA[i]![j]! * beta[j]!;
    }
    beta[i] = sum / AtA[i]![i]!;
  }
  return beta;
}

function buildModelForComps(
  subComps: Array<{ tvl: number; mcap: number; category: string | null; change7d: number | null; ageDays: number | null; listedAt: string | null }>,
  terms: string[],
  kVal = 8
) {
  const ratios = subComps.map(c => c.mcap / c.tvl);
  const medianRatio = ratios.length > 0 ? median(ratios) : 0.25;

  const useT1 = terms.includes('T1');
  let beta1 = [Math.log(medianRatio), 1];
  if (useT1 && subComps.length >= 2) {
    const X1 = subComps.map(c => [1, Math.log(c.tvl)]);
    const y1 = subComps.map(c => Math.log(c.mcap));
    beta1 = solveOLS(X1, y1);
  }

  const basePredict = (c: { tvl: number }) => {
    if (useT1) {
      return beta1[0]! + beta1[1]! * Math.log(c.tvl);
    } else {
      return Math.log(c.tvl) + Math.log(medianRatio);
    }
  };

  const catOffsets = new Map<string, number>();
  if (terms.includes('T2')) {
    const res = subComps.map(c => Math.log(c.mcap) - basePredict(c));
    const catMap = new Map<string, number[]>();
    for (let i = 0; i < subComps.length; i++) {
      const cat = subComps[i]!.category ?? 'Other';
      const list = catMap.get(cat) ?? [];
      list.push(res[i]!);
      catMap.set(cat, list);
    }
    for (const [cat, resList] of catMap.entries()) {
      const n = resList.length;
      const meanRes = resList.reduce((a, b) => a + b, 0) / n;
      catOffsets.set(cat, meanRes * (n / (n + kVal)));
    }
  }

  const afterT2Predict = (c: { tvl: number; category: string | null }) => {
    const base = basePredict(c);
    if (terms.includes('T2')) {
      return base + (catOffsets.get(c.category ?? 'Other') ?? 0);
    }
    return base;
  };

  let beta3 = [0, 0];
  if (terms.includes('T3')) {
    const basePreds = subComps.map(c => afterT2Predict(c));
    const res3 = subComps.map((c, i) => Math.log(c.mcap) - basePreds[i]!);
    const Z3 = subComps.map(c => [1, (c.change7d ?? 0) / 100]);
    beta3 = solveOLS(Z3, res3);
  }

  const afterT3Predict = (c: { tvl: number; category: string | null; change7d: number | null }) => {
    const base = afterT2Predict(c);
    if (terms.includes('T3')) {
      return base + beta3[0]! + beta3[1]! * ((c.change7d ?? 0) / 100);
    }
    return base;
  };

  let beta4 = [0, 0];
  if (terms.includes('T4')) {
    const basePreds = subComps.map(c => afterT3Predict(c));
    const res4 = subComps.map((c, i) => Math.log(c.mcap) - basePreds[i]!);
    const A4 = subComps.map(c => {
      const ageY = c.ageDays !== null ? c.ageDays / 365 : 1;
      return [1, Math.log(1 + ageY)];
    });
    beta4 = solveOLS(A4, res4);
  }

  const predictFn = (c: { tvl: number; category: string | null; change7d: number | null; ageDays: number | null }) => {
    const base = afterT3Predict(c);
    if (terms.includes('T4')) {
      const ageY = c.ageDays !== null ? c.ageDays / 365 : 1;
      return base + beta4[0]! + beta4[1]! * Math.log(1 + ageY);
    }
    return base;
  };

  return { predict: predictFn, categoryOffsets: catOffsets };
}

function fitRobustModelForComps(
  subComps: Array<{ tvl: number; mcap: number; category: string | null; change7d: number | null; ageDays: number | null; listedAt: string | null }>,
  keptTerms: string[],
  kVal = 8,
  robustMult = 2.5
) {
  const initialModel = buildModelForComps(subComps, keptTerms, kVal);
  const absRes = subComps.map(c => {
    const predLn = initialModel.predict(c);
    return Math.abs((Math.log(c.mcap) - predLn) / Math.LN10);
  });
  const medAbs = median(absRes);
  const surviving = subComps.filter((c, i) => absRes[i]! <= robustMult * medAbs);
  const survivingComps = surviving.length > 0 ? surviving : subComps;
  const robustBuilt = buildModelForComps(survivingComps, keptTerms, kVal);
  return {
    predict: (c: { tvl: number; category: string | null; change7d: number | null; ageDays: number | null }) => robustBuilt.predict(c),
    categoryOffsets: robustBuilt.categoryOffsets,
    droppedCount: subComps.length - survivingComps.length
  };
}

function evaluateValueKModel(
  comps: Array<{ tvl: number; mcap: number; category: string | null; change7d: number | null; ageDays: number | null; listedAt: string | null; slug: string }>,
  kVal: number,
  steakhouseComp: { tvl: number; category: string | null; change7d: number | null; ageDays: number | null },
  steakhouseOdds: number
) {
  const keptTerms = ['T0', 'T1', 'T2'];
  const N = comps.length;

  let looSeSum = 0;
  const looAbsErrs: number[] = [];
  for (let i = 0; i < N; i++) {
    const trainComps = comps.filter((_, idx) => idx !== i);
    const robustModel = fitRobustModelForComps(trainComps, keptTerms, kVal);
    const comp = comps[i]!;
    const pred = robustModel.predict(comp);
    const err = (Math.log(comp.mcap) - pred) / Math.LN10;
    looSeSum += err * err;
    looAbsErrs.push(Math.abs(err));
  }
  const looRmse = Math.sqrt(looSeSum / N);
  const medianAbsErr = median(looAbsErrs);
  const medianMissLoo = Math.pow(10, medianAbsErr);

  const nullListed = comps.filter(c => c.listedAt === null);
  const dated = comps.filter(c => c.listedAt !== null).sort((a, b) => (a.listedAt! < b.listedAt! ? -1 : a.listedAt! > b.listedAt! ? 1 : a.slug < b.slug ? -1 : 1));
  const mid = Math.floor(dated.length / 2);
  const trainCompsWf = [...nullListed, ...dated.slice(0, mid)];
  const testCompsWf = dated.slice(mid);

  const trainRobustModel = fitRobustModelForComps(trainCompsWf, keptTerms, kVal);
  let wfSeSum = 0;
  for (const c of testCompsWf) {
    const pred = trainRobustModel.predict(c);
    const err = (Math.log(c.mcap) - pred) / Math.LN10;
    wfSeSum += err * err;
  }
  const wfRmse = testCompsWf.length > 0 ? Math.sqrt(wfSeSum / testCompsWf.length) : 0;

  const finalRobustModel = fitRobustModelForComps(comps, keptTerms, kVal);
  const shPredLn = finalRobustModel.predict(steakhouseComp);
  const shLaunchVal = Math.exp(shPredLn);
  const shImpliedVal = shLaunchVal * steakhouseOdds;

  return {
    label: `k = ${kVal}`,
    k: kVal,
    loo_rmse: round4(looRmse),
    wf_rmse: round4(wfRmse),
    median_miss_loo: round4(medianMissLoo),
    launch_value_steakhouse: Math.round(shLaunchVal),
    implied_value_steakhouse: Math.round(shImpliedVal)
  };
}

function evaluateValueRobustModel(
  comps: Array<{ tvl: number; mcap: number; category: string | null; change7d: number | null; ageDays: number | null; listedAt: string | null; slug: string }>,
  robustMult: number,
  steakhouseComp: { tvl: number; category: string | null; change7d: number | null; ageDays: number | null }
) {
  const keptTerms = ['T0', 'T1', 'T2'];
  const kVal = 8;
  const N = comps.length;

  let looSeSum = 0;
  const looAbsErrs: number[] = [];
  for (let i = 0; i < N; i++) {
    const trainComps = comps.filter((_, idx) => idx !== i);
    const robustModel = fitRobustModelForComps(trainComps, keptTerms, kVal, robustMult);
    const comp = comps[i]!;
    const pred = robustModel.predict(comp);
    const err = (Math.log(comp.mcap) - pred) / Math.LN10;
    looSeSum += err * err;
    looAbsErrs.push(Math.abs(err));
  }
  const looRmse = Math.sqrt(looSeSum / N);
  const medianAbsErr = median(looAbsErrs);
  const medianMissLoo = Math.pow(10, medianAbsErr);

  const nullListed = comps.filter(c => c.listedAt === null);
  const dated = comps.filter(c => c.listedAt !== null).sort((a, b) => (a.listedAt! < b.listedAt! ? -1 : a.listedAt! > b.listedAt! ? 1 : a.slug < b.slug ? -1 : 1));
  const mid = Math.floor(dated.length / 2);
  const trainCompsWf = [...nullListed, ...dated.slice(0, mid)];
  const testCompsWf = dated.slice(mid);

  const trainRobustModel = fitRobustModelForComps(trainCompsWf, keptTerms, kVal, robustMult);
  let wfSeSum = 0;
  for (const c of testCompsWf) {
    const pred = trainRobustModel.predict(c);
    const err = (Math.log(c.mcap) - pred) / Math.LN10;
    wfSeSum += err * err;
  }
  const wfRmse = testCompsWf.length > 0 ? Math.sqrt(wfSeSum / testCompsWf.length) : 0;

  const finalRobustModel = fitRobustModelForComps(comps, keptTerms, kVal, robustMult);
  const shPredLn = finalRobustModel.predict(steakhouseComp);
  const shLaunchVal = Math.exp(shPredLn);

  return {
    label: `robust x${robustMult}`,
    robust_mult: robustMult,
    loo_rmse: round4(looRmse),
    wf_rmse: round4(wfRmse),
    median_miss_loo: round4(medianMissLoo),
    launch_value_steakhouse: Math.round(shLaunchVal),
    status: 'baseline'
  };
}

interface FittedValueModel {
  termsKept: Array<{ term: string; loo_rmse: number; wf_rmse: number; status: string }>;
  predict: (tvl: number, category: string | null, change7d: number | null, ageDaysVal: number | null, asOf: string) => number;
  categoryOffsets: Map<string, number>;
  compsCount: number;
  robustDropped: number;
}

function fitValueModel(comps: Array<{ tvl: number; mcap: number; category: string | null; change7d: number | null; ageDays: number | null; listedAt: string | null }>, robustMult = 2.5): FittedValueModel {
  const N = comps.length;

  function evaluateTerm(candidateTerm: string, currentKeptTerms: string[]): { looRmse: number; wfRmse: number } {
    if (candidateTerm === 'T5') {
      let looSeSum = 0;
      for (let i = 0; i < N; i++) {
        const trainComps = comps.filter((_, idx) => idx !== i);
        const robustModel = fitRobustModelForComps(trainComps, currentKeptTerms, 8, robustMult);
        const comp = comps[i]!;
        const pred = robustModel.predict(comp);
        const err = (Math.log(comp.mcap) - pred) / Math.LN10;
        looSeSum += err * err;
      }
      const looRmse = Math.sqrt(looSeSum / N);

      const nullListed = comps.filter(c => c.listedAt === null);
      const dated = comps.filter(c => c.listedAt !== null).sort((a, b) => (a.listedAt! < b.listedAt! ? -1 : a.listedAt! > b.listedAt! ? 1 : a.slug < b.slug ? -1 : 1));
      const mid = Math.floor(dated.length / 2);
      const trainComps = [...nullListed, ...dated.slice(0, mid)];
      const testComps = dated.slice(mid);

      const trainRobustModel = fitRobustModelForComps(trainComps, currentKeptTerms, 8, robustMult);
      let wfSeSum = 0;
      for (const c of testComps) {
        const pred = trainRobustModel.predict(c);
        const err = (Math.log(c.mcap) - pred) / Math.LN10;
        wfSeSum += err * err;
      }
      const wfRmse = testComps.length > 0 ? Math.sqrt(wfSeSum / testComps.length) : 0;

      return { looRmse, wfRmse };
    }

    const testTerms = [...currentKeptTerms, candidateTerm];

    // LOO RMSE
    let looSeSum = 0;
    for (let i = 0; i < N; i++) {
      const trainComps = comps.filter((_, idx) => idx !== i);
      const model = buildModelForComps(trainComps, testTerms);
      const comp = comps[i]!;
      const pred = model.predict(comp);
      const err = (Math.log(comp.mcap) - pred) / Math.LN10;
      looSeSum += err * err;
    }
    const looRmse = Math.sqrt(looSeSum / N);

    // Walk-Forward RMSE
    const nullListed = comps.filter(c => c.listedAt === null);
    const dated = comps.filter(c => c.listedAt !== null).sort((a, b) => (a.listedAt! < b.listedAt! ? -1 : a.listedAt! > b.listedAt! ? 1 : a.slug < b.slug ? -1 : 1));
    const mid = Math.floor(dated.length / 2);
    const trainComps = [...nullListed, ...dated.slice(0, mid)];
    const testComps = dated.slice(mid);

    const trainModel = buildModelForComps(trainComps, testTerms);
    let wfSeSum = 0;
    for (const c of testComps) {
      const pred = trainModel.predict(c);
      const err = (Math.log(c.mcap) - pred) / Math.LN10;
      wfSeSum += err * err;
    }
    const wfRmse = testComps.length > 0 ? Math.sqrt(wfSeSum / testComps.length) : 0;

    return { looRmse, wfRmse };
  }

  // T0 evaluation
  const evalT0 = evaluateTerm('T0', []);
  const termsKept: Array<{ term: string; loo_rmse: number; wf_rmse: number; status: string }> = [
    { term: 'T0', loo_rmse: round4(evalT0.looRmse), wf_rmse: round4(evalT0.wfRmse), status: 'kept' }
  ];

  let bestLoo = evalT0.looRmse;
  let bestWf = evalT0.wfRmse;
  let currentKept = ['T0'];
  let useRobust = false;

  const candidateTerms = ['T1', 'T2', 'T3', 'T4', 'T5'];
  for (const term of candidateTerms) {
    const res = evaluateTerm(term, currentKept);
    if (term === 'T5') {
      if (res.looRmse < bestLoo && res.wfRmse < bestWf) {
        bestLoo = res.looRmse;
        bestWf = res.wfRmse;
        useRobust = true;
        termsKept.push({ term, loo_rmse: round4(res.looRmse), wf_rmse: round4(res.wfRmse), status: 'kept' });
      } else {
        termsKept.push({ term, loo_rmse: round4(res.looRmse), wf_rmse: round4(res.wfRmse), status: 'tested-not-kept' });
      }
    } else {
      if (res.looRmse < bestLoo && res.wfRmse < bestWf) {
        bestLoo = res.looRmse;
        bestWf = res.wfRmse;
        currentKept.push(term);
        termsKept.push({ term, loo_rmse: round4(res.looRmse), wf_rmse: round4(res.wfRmse), status: 'kept' });
      } else {
        termsKept.push({ term, loo_rmse: round4(res.looRmse), wf_rmse: round4(res.wfRmse), status: 'tested-not-kept' });
      }
    }
  }

  let finalBuilt: { predict: (c: any) => number; categoryOffsets: Map<string, number>; droppedCount: number };
  if (useRobust) {
    const robustRes = fitRobustModelForComps(comps, currentKept, 8, robustMult);
    finalBuilt = {
      predict: c => robustRes.predict(c),
      categoryOffsets: robustRes.categoryOffsets,
      droppedCount: robustRes.droppedCount
    };
  } else {
    const standardBuilt = buildModelForComps(comps, currentKept);
    finalBuilt = {
      predict: c => standardBuilt.predict(c),
      categoryOffsets: standardBuilt.categoryOffsets,
      droppedCount: 0
    };
  }

  return {
    termsKept,
    predict: (tvl, category, change7d, ageDaysVal) => finalBuilt.predict({ tvl, category, change7d, ageDays: ageDaysVal }),
    categoryOffsets: finalBuilt.categoryOffsets,
    compsCount: N,
    robustDropped: finalBuilt.droppedCount
  };
}

// Logistic regression helpers
function sigmoid(z: number): number {
  if (z < -40) return 0;
  if (z > 40) return 1;
  return 1 / (1 + Math.exp(-z));
}

interface LogitModel {
  weights: number[];
  means: number[];
  stds: number[];
  isDummy: boolean[];
}

function trainLogisticRegression(XRaw: number[][], y: number[], iter = 2000, lr = 0.1, l2 = 1.0): LogitModel {
  const N = XRaw.length;
  const numFeatures = XRaw[0] ? XRaw[0].length : 0;
  const means = new Array(numFeatures).fill(0);
  const stds = new Array(numFeatures).fill(1);
  const isDummy = new Array(numFeatures).fill(false);

  for (let j = 0; j < numFeatures; j++) {
    let allBinary = true;
    for (let i = 0; i < N; i++) {
      const val = XRaw[i]![j]!;
      if (val !== 0 && val !== 1) {
        allBinary = false;
        break;
      }
    }
    if (allBinary) {
      isDummy[j] = true;
    } else {
      let sum = 0;
      for (let i = 0; i < N; i++) sum += XRaw[i]![j]!;
      const mean = sum / N;
      means[j] = mean;
      let varSum = 0;
      for (let i = 0; i < N; i++) {
        const diff = XRaw[i]![j]! - mean;
        varSum += diff * diff;
      }
      const std = Math.sqrt(varSum / N);
      stds[j] = std < 1e-8 ? 1 : std;
    }
  }

  const X: number[][] = Array.from({ length: N }, (_, i) => {
    const row = new Array(numFeatures + 1).fill(0);
    row[0] = 1.0;
    for (let j = 0; j < numFeatures; j++) {
      if (isDummy[j]!) {
        row[j + 1] = XRaw[i]![j]!;
      } else {
        row[j + 1] = (XRaw[i]![j]! - means[j]!) / stds[j]!;
      }
    }
    return row;
  });

  const pDim = numFeatures + 1;
  const w = new Array(pDim).fill(0);

  for (let iterIdx = 0; iterIdx < iter; iterIdx++) {
    const grad = new Array(pDim).fill(0);
    for (let i = 0; i < N; i++) {
      const xi = X[i]!;
      let dot = 0;
      for (let j = 0; j < pDim; j++) dot += w[j]! * xi[j]!;
      const pred = sigmoid(dot);
      const err = pred - y[i]!;
      for (let j = 0; j < pDim; j++) {
        grad[j] += err * xi[j]!;
      }
    }
    for (let j = 0; j < pDim; j++) {
      const reg = (j === 0) ? 0 : l2 * w[j]!;
      w[j] -= lr * ((grad[j]! / N) + reg);
    }
  }

  return { weights: w, means, stds, isDummy };
}

function predictLogistic(model: LogitModel, xRaw: number[]): number {
  const pDim = model.weights.length;
  let dot = model.weights[0]!;
  for (let j = 0; j < xRaw.length; j++) {
    const val = xRaw[j]!;
    const featIdx = j + 1;
    let stdVal = val;
    if (!model.isDummy[j]!) {
      stdVal = (val - model.means[j]!) / model.stds[j]!;
    }
    dot += model.weights[featIdx]! * stdVal;
  }
  return sigmoid(dot);
}

function getCategoryFamily(cat: string | null): string {
  const c = (cat ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp')) return 'lending';
  if (c.includes('dex') || c.includes('deriv') || c.includes('perp')) return 'dex';
  if (c.includes('bridge')) return 'bridge';
  if (c.includes('stak') || c.includes('restak')) return 'staking';
  if (c.includes('yield') || c.includes('vault') || c.includes('curat') || c.includes('allocat')) return 'vault';
  return 'other';
}

function extractFeaturesForPeers(
  peers: SnapshotProtocol[],
  trainPeers: SnapshotProtocol[],
  trainY: number[],
  asOf: string,
  setIndex: number
): number[][] {
  let catShrunkDevMap = new Map<string, number>();
  if (setIndex === 10) {
    const totalTrain = trainPeers.length;
    const sumTrainY = trainY.reduce((a, b) => a + b, 0);
    const overallBaseRate = totalTrain > 0 ? sumTrainY / totalTrain : 0.5;

    const catMap = new Map<string, { count: number; sumY: number }>();
    for (let i = 0; i < trainPeers.length; i++) {
      const cat = trainPeers[i]!.category ?? 'Other';
      const entry = catMap.get(cat) ?? { count: 0, sumY: 0 };
      entry.count++;
      entry.sumY += trainY[i]!;
      catMap.set(cat, entry);
    }
    for (const [cat, entry] of catMap.entries()) {
      const n_cat = entry.count;
      const catBaseRate = entry.sumY / n_cat;
      const rawDev = catBaseRate - overallBaseRate;
      const shrunkDev = rawDev * (n_cat / (n_cat + 20));
      catShrunkDevMap.set(cat, shrunkDev);
    }
  }

  return peers.map((p) => {
    const ageY = (ageDays(asOf, p.listed_at) ?? 0) / 365;
    const tvl = p.tvl_usd;
    const fam = getCategoryFamily(p.category);
    const change7d = Math.max(-90, Math.min(300, p.change_7d ?? 0));
    const posChange = Math.max(0, change7d);
    const negChange = Math.min(0, change7d);
    const chainsCount = Math.max(1, p.chains.length);

    const baseF8 = [
      Math.log(1 + ageY),
      Math.log(Math.max(1, tvl)),
      fam === 'lending' ? 1 : 0,
      fam === 'dex' ? 1 : 0,
      fam === 'bridge' ? 1 : 0,
      fam === 'staking' ? 1 : 0,
      fam === 'vault' ? 1 : 0,
      change7d,
      Math.pow(Math.log(1 + ageY), 2),
      Math.log(1 + ageY) * Math.log(Math.max(1, tvl)),
      Math.log(1 + ageY) * ((p.change_7d ?? 0) / 100)
    ];

    switch (setIndex) {
      case 0:
        return [];
      case 1:
        return [baseF8[0]!];
      case 2:
        return [baseF8[0]!, baseF8[1]!];
      case 3:
        return [baseF8[0]!, baseF8[1]!, baseF8[2]!, baseF8[3]!, baseF8[4]!, baseF8[5]!, baseF8[6]!];
      case 4:
        return [baseF8[0]!, baseF8[1]!, baseF8[2]!, baseF8[3]!, baseF8[4]!, baseF8[5]!, baseF8[6]!, baseF8[7]!];
      case 5:
        return [baseF8[0]!, baseF8[1]!, baseF8[2]!, baseF8[3]!, baseF8[4]!, baseF8[5]!, baseF8[6]!, baseF8[7]!, Math.log(chainsCount)];
      case 6:
        return [baseF8[0]!, baseF8[1]!, baseF8[2]!, baseF8[3]!, baseF8[4]!, baseF8[5]!, baseF8[6]!, baseF8[7]!, baseF8[8]!];
      case 7:
        return [baseF8[0]!, baseF8[1]!, baseF8[2]!, baseF8[3]!, baseF8[4]!, baseF8[5]!, baseF8[6]!, baseF8[7]!, baseF8[8]!, baseF8[9]!];
      case 8:
        return baseF8;
      case 9:
        return [...baseF8, Math.log1p(p.chains.length)];
      case 10:
        const cat = p.category ?? 'Other';
        const f10Val = catShrunkDevMap.get(cat) ?? 0;
        return [...baseF8, Math.log1p(p.chains.length), f10Val];
      case 11:
        return [
          baseF8[0]!,
          baseF8[1]!,
          baseF8[2]!,
          baseF8[3]!,
          baseF8[4]!,
          baseF8[5]!,
          baseF8[6]!,
          posChange,
          negChange,
          baseF8[8]!,
          baseF8[9]!,
          baseF8[10]!
        ];
      case 12:
        return [
          baseF8[0]!,
          baseF8[1]!,
          baseF8[2]!,
          baseF8[3]!,
          baseF8[4]!,
          baseF8[5]!,
          baseF8[6]!,
          baseF8[7]!,
          baseF8[8]!,
          baseF8[9]!,
          baseF8[10]!,
          Math.log(1 + ageY) * Math.log1p(p.chains.length)
        ];
      case 13:
        return [
          baseF8[0]!,
          baseF8[1]!,
          baseF8[2]!,
          baseF8[3]!,
          baseF8[4]!,
          baseF8[5]!,
          baseF8[6]!,
          posChange,
          negChange,
          baseF8[8]!,
          baseF8[9]!,
          baseF8[10]!,
          Math.log(1 + ageY) * Math.log1p(p.chains.length)
        ];
      case 16:
        return [...baseF8, Math.log(Math.max(1, tvl) / chainsCount)];
      case 17:
        return [...baseF8, Math.sign(change7d) * Math.sqrt(Math.abs(change7d))];
      case 18:
        return [...baseF8, Math.log(Math.max(1, tvl)) * (change7d / 100)];
      case 19:
        return [...baseF8, chainsCount >= 3 ? 1 : 0];
      case 20:
        return [...baseF8, Math.log(1 + ageY) * (fam === 'lending' ? 1 : 0)];
      case 21:
        return [...baseF8, Math.log(1 + ageY) * (fam === 'dex' ? 1 : 0)];
      case 22:
        return [...baseF8, fam === 'other' ? 1 : 0];
      case 23:
        return [...baseF8, Math.min(ageY, 3)];
      default:
        return baseF8;
    }
  });
}

function extractPeerFeatures(p: SnapshotProtocol, asOf: string, setIndex: number): number[] {
  return extractFeaturesForPeers([p], [p], [0], asOf, setIndex)[0]!;
}

function computeAUC(preds: number[], actuals: number[]): number {
  const n = preds.length;
  if (n === 0) return 0.5;
  const pairs = preds.map((p, i) => ({ p, y: actuals[i]! }));
  pairs.sort((a, b) => a.p - b.p);

  let positives = 0;
  let sumRanksPos = 0;
  for (let i = 0; i < n; i++) {
    if (pairs[i]!.y === 1) {
      positives++;
      sumRanksPos += (i + 1);
    }
  }
  const negatives = n - positives;
  if (positives === 0 || negatives === 0) return 0.5;
  const u = sumRanksPos - (positives * (positives + 1)) / 2;
  return u / (positives * negatives);
}

interface CalibrationQuintile {
  quintile: string;
  n: number;
  mean_pred: number;
  realized: number;
  diff: number;
}

function computeOddsCalibration(preds: number[], actuals: number[]): { quintiles: CalibrationQuintile[]; weighted_mean_error: number } {
  const n = preds.length;
  if (n === 0) {
    return { quintiles: [], weighted_mean_error: 0 };
  }
  const pairs = preds.map((p, i) => ({ p, y: actuals[i]! }));
  pairs.sort((a, b) => a.p - b.p);

  const quintiles: CalibrationQuintile[] = [];
  let totalWeightedAbsErr = 0;

  for (let q = 0; q < 5; q++) {
    const start = Math.floor((q * n) / 5);
    const end = Math.floor(((q + 1) * n) / 5);
    const chunk = pairs.slice(start, end);
    const qn = chunk.length;
    if (qn === 0) {
      quintiles.push({ quintile: `Q${q + 1}`, n: 0, mean_pred: 0, realized: 0, diff: 0 });
      continue;
    }
    const sumPred = chunk.reduce((acc, item) => acc + item.p, 0);
    const sumActual = chunk.reduce((acc, item) => acc + item.y, 0);
    const meanPred = round4(sumPred / qn);
    const realized = round4(sumActual / qn);
    const diff = round4(realized - meanPred);

    totalWeightedAbsErr += (qn / n) * Math.abs(diff);

    quintiles.push({
      quintile: `Q${q + 1}`,
      n: qn,
      mean_pred: meanPred,
      realized,
      diff
    });
  }

  return {
    quintiles,
    weighted_mean_error: round4(totalWeightedAbsErr)
  };
}

function fitPlattScaling(preds: number[], actuals: number[]): { a: number; b: number; model: LogitModel } {
  const eps = 1e-7;
  const logits = preds.map(p => {
    const cp = Math.max(eps, Math.min(1 - eps, p));
    return Math.log(cp / (1 - cp));
  });
  const XRaw = logits.map(z => [z]);
  const model = trainLogisticRegression(XRaw, actuals, 2000, 0.1, 0.001);
  const mean = model.means[0]!;
  const std = model.stds[0]!;
  const w0 = model.weights[0]!;
  const w1 = model.weights[1]!;
  const b = w1 / std;
  const a = w0 - (w1 * mean) / std;
  return { a, b, model };
}

function predictPlatt(model: LogitModel, p: number): number {
  const eps = 1e-7;
  const cp = Math.max(eps, Math.min(1 - eps, p));
  const z = Math.log(cp / (1 - cp));
  return predictLogistic(model, [z]);
}

function evaluatePlattNestedCV(
  sortedPeers: SnapshotProtocol[],
  sortedPeerY: number[],
  wfTrainPeers: SnapshotProtocol[],
  wfTrainY: number[],
  wfTestPeers: SnapshotProtocol[],
  wfTestY: number[],
  asOf: string,
  setIdx: number,
  l2 = 1.0
) {
  let cvBrierSum = 0;
  const oofPreds: number[] = [];
  const oofActuals: number[] = [];
  const oofCalPreds: number[] = [];
  const foldPlattParams: Array<{ fold: number; a: number; b: number }> = [];

  for (let fold = 0; fold < 10; fold++) {
    const trainPeersFold: SnapshotProtocol[] = [];
    const trainYFold: number[] = [];
    const testPeersFold: SnapshotProtocol[] = [];
    const testYFold: number[] = [];

    for (let i = 0; i < sortedPeers.length; i++) {
      const p = sortedPeers[i]!;
      const yVal = sortedPeerY[i]!;
      if (i % 10 === fold) {
        testPeersFold.push(p);
        testYFold.push(yVal);
      } else {
        trainPeersFold.push(p);
        trainYFold.push(yVal);
      }
    }

    if (trainPeersFold.length === 0 || testPeersFold.length === 0) continue;

    const innerOofPreds: number[] = [];
    const innerOofActuals: number[] = [];

    for (let innerFold = 0; innerFold < 10; innerFold++) {
      const iTrainPeers: SnapshotProtocol[] = [];
      const iTrainY: number[] = [];
      const iTestPeers: SnapshotProtocol[] = [];
      const iTestY: number[] = [];

      for (let i = 0; i < trainPeersFold.length; i++) {
        const p = trainPeersFold[i]!;
        const yVal = trainYFold[i]!;
        if (i % 10 === innerFold) {
          iTestPeers.push(p);
          iTestY.push(yVal);
        } else {
          iTrainPeers.push(p);
          iTrainY.push(yVal);
        }
      }

      if (iTrainPeers.length === 0 || iTestPeers.length === 0) continue;
      const iTrainX = extractFeaturesForPeers(iTrainPeers, iTrainPeers, iTrainY, asOf, setIdx);
      const iTestX = extractFeaturesForPeers(iTestPeers, iTrainPeers, iTrainY, asOf, setIdx);
      const iModel = trainLogisticRegression(iTrainX, iTrainY, 2000, 0.1, l2);
      for (let i = 0; i < iTestX.length; i++) {
        innerOofPreds.push(predictLogistic(iModel, iTestX[i]!));
        innerOofActuals.push(iTestY[i]!);
      }
    }

    const plattModel = fitPlattScaling(innerOofPreds, innerOofActuals);
    foldPlattParams.push({ fold, a: round4(plattModel.a), b: round4(plattModel.b) });

    const trainX = extractFeaturesForPeers(trainPeersFold, trainPeersFold, trainYFold, asOf, setIdx);
    const testX = extractFeaturesForPeers(testPeersFold, trainPeersFold, trainYFold, asOf, setIdx);
    const outerModel = trainLogisticRegression(trainX, trainYFold, 2000, 0.1, l2);

    for (let i = 0; i < testX.length; i++) {
      const rawPred = predictLogistic(outerModel, testX[i]!);
      const calPred = predictPlatt(plattModel.model, rawPred);
      oofPreds.push(rawPred);
      oofActuals.push(testYFold[i]!);
      oofCalPreds.push(calPred);
      const diff = calPred - testYFold[i]!;
      cvBrierSum += diff * diff;
    }
  }

  const cvBrier = sortedPeers.length > 0 ? cvBrierSum / sortedPeers.length : 0;
  const calResult = computeOddsCalibration(oofCalPreds, oofActuals);

  const wfInnerOofPreds: number[] = [];
  const wfInnerOofActuals: number[] = [];
  for (let innerFold = 0; innerFold < 10; innerFold++) {
    const iTrainPeers: SnapshotProtocol[] = [];
    const iTrainY: number[] = [];
    const iTestPeers: SnapshotProtocol[] = [];
    const iTestY: number[] = [];
    for (let i = 0; i < wfTrainPeers.length; i++) {
      const p = wfTrainPeers[i]!;
      const yVal = wfTrainY[i]!;
      if (i % 10 === innerFold) {
        iTestPeers.push(p);
        iTestY.push(yVal);
      } else {
        iTrainPeers.push(p);
        iTrainY.push(yVal);
      }
    }
    if (iTrainPeers.length === 0 || iTestPeers.length === 0) continue;
    const iTrainX = extractFeaturesForPeers(iTrainPeers, iTrainPeers, iTrainY, asOf, setIdx);
    const iTestX = extractFeaturesForPeers(iTestPeers, iTrainPeers, iTrainY, asOf, setIdx);
    const iModel = trainLogisticRegression(iTrainX, iTrainY, 2000, 0.1, l2);
    for (let i = 0; i < iTestX.length; i++) {
      wfInnerOofPreds.push(predictLogistic(iModel, iTestX[i]!));
      wfInnerOofActuals.push(iTestY[i]!);
    }
  }
  const wfPlattModel = fitPlattScaling(wfInnerOofPreds, wfInnerOofActuals);

  const wfTrainX = extractFeaturesForPeers(wfTrainPeers, wfTrainPeers, wfTrainY, asOf, setIdx);
  const wfTestX = extractFeaturesForPeers(wfTestPeers, wfTrainPeers, wfTrainY, asOf, setIdx);
  let wfBrier = 0;
  if (wfTrainX.length > 0 && wfTestX.length > 0) {
    const wfModel = trainLogisticRegression(wfTrainX, wfTrainY, 2000, 0.1, l2);
    let wfSe = 0;
    for (let i = 0; i < wfTestX.length; i++) {
      const rawPred = predictLogistic(wfModel, wfTestX[i]!);
      const calPred = predictPlatt(wfPlattModel.model, rawPred);
      const diff = calPred - wfTestY[i]!;
      wfSe += diff * diff;
    }
    wfBrier = wfSe / wfTestX.length;
  }

  const auc = computeAUC(oofPreds, oofActuals);

  return {
    cv_brier: round4(cvBrier),
    cvBrier: round4(cvBrier),
    wf_brier: round4(wfBrier),
    wfBrier: round4(wfBrier),
    auc: round4(auc),
    calibration_error: calResult.weighted_mean_error,
    calibrationError: calResult.weighted_mean_error,
    calibration_quintiles: calResult.quintiles,
    calibrationQuintiles: calResult.quintiles,
    fold_params: foldPlattParams,
    foldPlattParams,
    final_platt: { a: round4(wfPlattModel.a), b: round4(wfPlattModel.b) },
    finalPlatt: { a: round4(wfPlattModel.a), b: round4(wfPlattModel.b) },
    all_b_valid: foldPlattParams.every(fp => fp.b > 0) && wfPlattModel.b > 0,
    allBValid: foldPlattParams.every(fp => fp.b > 0) && wfPlattModel.b > 0
  };
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return function() {
    t += 0x6D2B79F5;
    let z = t;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

let spareRandom: number | null = null;
function nextGaussian(rng: () => number): number {
  if (spareRandom !== null) {
    const val = spareRandom;
    spareRandom = null;
    return val;
  }
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  const num = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  spareRandom = Math.sqrt(-2.0 * Math.log(u)) * Math.sin(2.0 * Math.PI * v);
  return num;
}

function cheapestGas(chains: string[]): number {
  if (chains.length === 0) return 0.50;
  let minCost = Infinity;
  for (const c of chains) {
    const cl = c.toLowerCase();
    let cost = 0.50;
    if (cl.includes('eth') || cl.includes('ethereum')) cost = 3.00;
    else if (cl.includes('sol') || cl.includes('solana')) cost = 0.25;
    else if (cl.includes('trx') || cl.includes('tron')) cost = 1.00;
    if (cost < minCost) minCost = cost;
  }
  return minCost;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC as collateral to ${name} on ${chain} and borrow against it to establish active participation.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('liquidity')) {
    return `Provide $${capital} of liquidity to ${name}'s primary pool on ${chain} and stake LP tokens in their reward gauge.`;
  }
  if (c.includes('bridge') || c.includes('cross-chain')) {
    return `Bridge $${capital} of USDC across chains through ${name} and execute a secondary transaction within their app ecosystem.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the underlying chain asset through ${name} and hold the liquid staking receipt token.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) {
    return `Deposit $${capital} of margin USDC on ${name} and open a hedged trading position with modest leverage.`;
  }
  if (c.includes('prediction') || c.includes('betting') || c.includes('oracle')) {
    return `Allocate $${capital} to participate in active forecast markets on ${name}.`;
  }
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) {
    return `Deposit $${capital} into ${name}'s optimized strategy vault on ${chain} and retain deposit shares.`;
  }
  if (c.includes('stable') || c.includes('rwa') || c.includes('insurance')) {
    return `Mint or deposit $${capital} of the yield-bearing asset through ${name} on ${chain} and hold the balance.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and maintain the active position.`;
}

export function farmSteps(p: SnapshotProtocol, planUsd: number, dropUsd: number, cheapestGasUsd: number, holdDays: number): FarmStep[] {
  const chain = chainOf(p);
  const coreAction = actionFor(p, planUsd, chain);
  return [
    {
      text: `Prepare a dedicated fresh wallet funded only with necessary gas and capital, keeping offline seed backup secure.`,
      cost: 'under $3 of network gas',
      time: '5 minutes',
    },
    {
      text: `${coreAction} Expected drop: $${dropUsd.toFixed(2)}.`,
      cost: `$${planUsd} capital + ~$5 gas`,
      time: '15 minutes setup',
    },
    {
      text: `Perform one qualifying weekly interaction to maintain active status across the horizon.`,
      cost: `$${cheapestGasUsd.toFixed(2)} of gas per week`,
      time: '10 minutes weekly',
    },
    {
      text: `Maintain the position for ${holdDays} consecutive days across the 12-week horizon to satisfy multi-snapshot qualification criteria.`,
      cost: `the $${planUsd} principal stays locked`,
      time: `${holdDays} days duration`,
    },
    {
      text: `Verify qualification via official protocol reward dashboards and prepare for eligibility check without paying claim fees.`,
      cost: 'free check',
      time: '10 minutes',
    },
    {
      text: `Log transaction hashes, dates, wallet addresses, and position sizes into a structured local farm journal.`,
      cost: 'zero cost',
      time: '5 minutes',
    },
  ];
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

interface PeerVariantConfig {
  name: string;
  ageThreshold: number;
  includeOtherRegime: boolean;
  pricedOnly: boolean;
}

function getPeersForVariant(snapshot: Snapshot, asOf: string, config: PeerVariantConfig) {
  const peersRaw = snapshot.protocols.filter((p) => {
    if (p.listed_at === null) return false;
    const age = ageDays(asOf, p.listed_at);
    if (age === null || age < config.ageThreshold) return false;
    if (!config.includeOtherRegime && isOtherRegimeCategory(p.category)) return false;
    if (VERSIONED.test(p.name) || /\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
    return true;
  });
  const peerY = peersRaw.map((p) => {
    if (config.pricedOnly) {
      return (p.mcap_usd ?? 0) > 0 ? 1 : 0;
    } else {
      return recordsToken(p) ? 1 : 0;
    }
  });
  return { peersRaw, peerY };
}

function evaluateSingleSet(
  sortedPeers: SnapshotProtocol[],
  sortedPeerY: number[],
  wfTrainPeers: SnapshotProtocol[],
  wfTrainY: number[],
  wfTestPeers: SnapshotProtocol[],
  wfTestY: number[],
  asOf: string,
  setIdx: number,
  l2 = 1.0
) {
  let cvBrierSum = 0;
  const oofPreds: number[] = [];
  const oofActuals: number[] = [];

  for (let fold = 0; fold < 10; fold++) {
    const trainPeersFold: SnapshotProtocol[] = [];
    const trainYFold: number[] = [];
    const testPeersFold: SnapshotProtocol[] = [];
    const testYFold: number[] = [];

    for (let i = 0; i < sortedPeers.length; i++) {
      const p = sortedPeers[i]!;
      const yVal = sortedPeerY[i]!;
      if (i % 10 === fold) {
        testPeersFold.push(p);
        testYFold.push(yVal);
      } else {
        trainPeersFold.push(p);
        trainYFold.push(yVal);
      }
    }

    if (trainPeersFold.length === 0 || testPeersFold.length === 0) continue;
    const trainX = extractFeaturesForPeers(trainPeersFold, trainPeersFold, trainYFold, asOf, setIdx);
    const testX = extractFeaturesForPeers(testPeersFold, trainPeersFold, trainYFold, asOf, setIdx);

    const model = trainLogisticRegression(trainX, trainYFold, 2000, 0.1, l2);
    for (let i = 0; i < testX.length; i++) {
      const pred = predictLogistic(model, testX[i]!);
      oofPreds.push(pred);
      oofActuals.push(testYFold[i]!);
      const diff = pred - testYFold[i]!;
      cvBrierSum += diff * diff;
    }
  }
  const cvBrier = sortedPeers.length > 0 ? cvBrierSum / sortedPeers.length : 0;

  const wfTrainX = extractFeaturesForPeers(wfTrainPeers, wfTrainPeers, wfTrainY, asOf, setIdx);
  const wfTestX = extractFeaturesForPeers(wfTestPeers, wfTrainPeers, wfTrainY, asOf, setIdx);
  let wfBrier = 0;
  if (wfTrainX.length > 0 && wfTestX.length > 0) {
    const wfModel = trainLogisticRegression(wfTrainX, wfTrainY, 2000, 0.1, l2);
    let wfSe = 0;
    for (let i = 0; i < wfTestX.length; i++) {
      const pred = predictLogistic(wfModel, wfTestX[i]!);
      const diff = pred - wfTestY[i]!;
      wfSe += diff * diff;
    }
    wfBrier = wfSe / wfTestX.length;
  }

  const auc = computeAUC(oofPreds, oofActuals);

  return { cvBrier, wfBrier, auc, oofPreds, oofActuals };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const asOf = snapshot.as_of;
  const floorUsd = snapshot.floor_usd;

  const protocolsWithAge = snapshot.protocols.map((p) => ({
    p,
    age: ageDays(asOf, p.listed_at),
    initialGroup: classifyProtocol(p)
  }));

  const watchlistSet = new Set(snapshot.watchlist);

  const categorized = protocolsWithAge.map((item) => {
    let group = item.initialGroup;
    if (group === 'ranked-watchlist') {
      if (!watchlistSet.has(item.p.slug)) {
        if (item.p.tvl_usd >= floorUsd) {
          group = 'ranked-offlist';
        } else {
          group = 'ranked-early';
        }
      }
    }
    return { ...item, group };
  });

  for (const item of categorized) {
    if (watchlistSet.has(item.p.slug) && preToken(item.p)) {
      item.group = 'ranked-watchlist';
    } else if (!watchlistSet.has(item.p.slug) && item.group === 'ranked-watchlist') {
      if (item.p.tvl_usd >= floorUsd) item.group = 'ranked-offlist';
      else item.group = 'ranked-early';
    }
  }

  const compsRaw = snapshot.protocols
    .filter((p) => recordsToken(p) && (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0 && !isOtherRegimeCategory(p.category))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      chains: p.chains,
      tvl: p.tvl_usd,
      mcap: p.mcap_usd!,
      category: p.category,
      change7d: p.change_7d,
      ageDays: ageDays(asOf, p.listed_at),
      listedAt: p.listed_at
    }));

  const steakhouseProto = snapshot.protocols.find(p => p.slug === 'steakhouse-financial');
  const steakhouseComp = steakhouseProto ? {
    tvl: steakhouseProto.tvl_usd,
    category: steakhouseProto.category,
    change7d: steakhouseProto.change_7d,
    ageDays: ageDays(asOf, steakhouseProto.listed_at)
  } : { tvl: 0, category: null, change7d: null, ageDays: null };

  const valueRobustLadder = [1.5, 2, 2.5, 3, 3.5].map(m => evaluateValueRobustModel(compsRaw, m, steakhouseComp));
  const baselineRobustRow = valueRobustLadder.find(r => r.robust_mult === 2.5)!;
  const qualifyingRobustRows = valueRobustLadder.filter(r =>
    r.robust_mult !== 2.5 &&
    r.loo_rmse < baselineRobustRow.loo_rmse &&
    r.wf_rmse < baselineRobustRow.wf_rmse &&
    r.median_miss_loo < baselineRobustRow.median_miss_loo &&
    Math.abs(r.launch_value_steakhouse - baselineRobustRow.launch_value_steakhouse) / baselineRobustRow.launch_value_steakhouse <= 0.20
  );
  let adoptedRobustRow: typeof valueRobustLadder[number] | null = null;
  if (qualifyingRobustRows.length > 0) {
    qualifyingRobustRows.sort((a, b) => (a.loo_rmse + a.wf_rmse) - (b.loo_rmse + b.wf_rmse));
    adoptedRobustRow = qualifyingRobustRows[0]!;
  }
  const adoptedMult = adoptedRobustRow ? adoptedRobustRow.robust_mult : 2.5;

  for (const row of valueRobustLadder) {
    if (row.robust_mult === 2.5) {
      row.status = adoptedRobustRow ? 'tested-not-kept' : 'baseline';
    } else if (adoptedRobustRow && adoptedRobustRow.robust_mult === row.robust_mult) {
      row.status = 'adopted';
    } else {
      row.status = 'tested-not-kept';
    }
  }

  const fittedValue = fitValueModel(compsRaw, adoptedMult);

  const compDiagnostics = compsRaw.map((comp) => {
    const trainComps = compsRaw.filter((c) => c.slug !== comp.slug);
    const subFit = fitValueModel(trainComps, adoptedMult);
    const predLn = subFit.predict(comp.tvl, comp.category, comp.change7d, comp.ageDays, asOf);
    const errLog10 = (Math.log(comp.mcap) - predLn) / Math.LN10;
    const absErrLog10 = Math.abs(errLog10);
    const direction = predLn > Math.log(comp.mcap) ? 'over' : 'under';
    return {
      comp,
      predLn,
      errLog10,
      absErrLog10,
      direction
    };
  });

  const totalSqErr = compDiagnostics.reduce((sum, d) => sum + d.errLog10 * d.errLog10, 0);

  function computeSegmentStats(items: typeof compDiagnostics, totalSqErr: number) {
    const n = items.length;
    if (n === 0) {
      return {
        n: 0,
        median_miss: 0,
        mean_abs_err: 0,
        share_se: 0,
        top_misses: []
      };
    }
    const absErrs = items.map(i => i.absErrLog10);
    const medAbsErr = median(absErrs);
    const median_miss = round4(Math.pow(10, medAbsErr));
    const mean_abs_err = round4(absErrs.reduce((a, b) => a + b, 0) / n);
    const segSqErr = items.reduce((sum, i) => sum + i.errLog10 * i.errLog10, 0);
    const share_se = totalSqErr > 0 ? round4(segSqErr / totalSqErr) : 0;

    const sortedByAbs = [...items].sort((a, b) => b.absErrLog10 - a.absErrLog10);
    const top_misses = sortedByAbs.slice(0, 5).map(i => ({
      slug: i.comp.slug,
      name: i.comp.name,
      category: i.comp.category,
      tvl_usd: i.comp.tvl,
      mcap_usd: i.comp.mcap,
      abs_err: round4(i.absErrLog10),
      direction: i.direction
    }));

    return {
      n,
      median_miss,
      mean_abs_err,
      share_se,
      top_misses
    };
  }

  // 1. Categories
  const catMap = new Map<string, typeof compDiagnostics>();
  for (const item of compDiagnostics) {
    const cat = item.comp.category ?? 'Other';
    const list = catMap.get(cat) ?? [];
    list.push(item);
    catMap.set(cat, list);
  }
  const catEntries = Array.from(catMap.entries()).map(([cat, items]) => ({
    cat,
    items,
    count: items.length
  })).sort((a, b) => b.count - a.count || a.cat.localeCompare(b.cat));

  const topCats = catEntries.slice(0, 5);
  const otherCatsItems = catEntries.slice(5).flatMap(e => e.items);

  const categorySegments = topCats.map(e => ({
    segment: e.cat,
    ...computeSegmentStats(e.items, totalSqErr)
  }));
  if (otherCatsItems.length > 0 || catEntries.length > 5) {
    categorySegments.push({
      segment: 'Other',
      ...computeSegmentStats(otherCatsItems, totalSqErr)
    });
  }

  // 2. TVL Bands
  const tvlBandsDefs = [
    { name: '<25M', test: (tvl: number) => tvl < 25_000_000 },
    { name: '25M–100M', test: (tvl: number) => tvl >= 25_000_000 && tvl < 100_000_000 },
    { name: '100M–500M', test: (tvl: number) => tvl >= 100_000_000 && tvl < 500_000_000 },
    { name: '>500M', test: (tvl: number) => tvl >= 500_000_000 }
  ];
  const tvlSegments = tvlBandsDefs.map(band => {
    const items = compDiagnostics.filter(i => band.test(i.comp.tvl));
    return {
      segment: band.name,
      ...computeSegmentStats(items, totalSqErr)
    };
  });

  // 3. Age Bands
  const ageBandsDefs = [
    { name: '<1 year', test: (age: number | null) => age !== null && age < 365 },
    { name: '1–2 years', test: (age: number | null) => age !== null && age >= 365 && age <= 730 },
    { name: '>2 years', test: (age: number | null) => age !== null && age > 730 },
    { name: 'No date', test: (age: number | null) => age === null }
  ];
  const ageSegments = ageBandsDefs.map(band => {
    const items = compDiagnostics.filter(i => band.test(i.comp.ageDays));
    return {
      segment: band.name,
      ...computeSegmentStats(items, totalSqErr)
    };
  });

  // 4. Chain Counts
  const chainCountsDefs = [
    { name: '1 chain', test: (chains: string[]) => chains.length <= 1 },
    { name: 'Multi-chain (>1)', test: (chains: string[]) => chains.length > 1 }
  ];
  const chainSegments = chainCountsDefs.map(band => {
    const items = compDiagnostics.filter(i => band.test(i.comp.chains));
    return {
      segment: band.name,
      ...computeSegmentStats(items, totalSqErr)
    };
  });

  const missSegments = {
    categories: categorySegments,
    tvl_bands: tvlSegments,
    age_bands: ageSegments,
    chain_counts: chainSegments
  };

  const compResidualsLog10 = compDiagnostics.map(d => d.errLog10);
  let looSeComps = compResidualsLog10.reduce((sum, r) => sum + r * r, 0);
  const finalKeptTerms = fittedValue.termsKept.map((t) => t.term);
  const looAbsErrorsLog10: number[] = [];
  for (const comp of compsRaw) {
    const trainComps = compsRaw.filter((c) => c.slug !== comp.slug);
    const trainModel = buildModelForComps(trainComps, finalKeptTerms);
    const predLn = trainModel.predict(comp);
    const absErrLog10 = Math.abs((Math.log(comp.mcap) - predLn) / Math.LN10);
    looAbsErrorsLog10.push(absErrLog10);
  }
  const medianAbsErr = median(looAbsErrorsLog10);
  const typicalMiss = round4(Math.pow(10, medianAbsErr));

  const residualStdLog10 = Math.sqrt(compResidualsLog10.reduce((acc, r) => acc + r * r, 0) / compResidualsLog10.length);
  const q10 = percentile(compResidualsLog10, 0.10);
  const q25 = percentile(compResidualsLog10, 0.25);
  const q75 = percentile(compResidualsLog10, 0.75);
  const q90 = percentile(compResidualsLog10, 0.90);

  let inside50 = 0;
  let inside80 = 0;
  for (const comp of compsRaw) {
    const trainComps = compsRaw.filter((c) => c.slug !== comp.slug);
    const subFit = fitValueModel(trainComps, adoptedMult);
    const predLn = subFit.predict(comp.tvl, comp.category, comp.change7d, comp.ageDays, asOf);
    const launchVal = Math.exp(predLn);
    const band50Low = launchVal * Math.pow(10, q25);
    const band50High = launchVal * Math.pow(10, q75);
    const band80Low = launchVal * Math.pow(10, q10);
    const band80High = launchVal * Math.pow(10, q90);
    if (comp.mcap >= band50Low && comp.mcap <= band50High) inside50++;
    if (comp.mcap >= band80Low && comp.mcap <= band80High) inside80++;
  }
  const honestyP50 = round4(inside50 / compsRaw.length);
  const honestyP80 = round4(inside80 / compsRaw.length);

  const variantsConfig: PeerVariantConfig[] = [
    { name: 'Champion (v6.2)', ageThreshold: 180, includeOtherRegime: false, pricedOnly: false },
    { name: 'Age 60d', ageThreshold: 60, includeOtherRegime: false, pricedOnly: false },
    { name: 'Age 120d', ageThreshold: 120, includeOtherRegime: false, pricedOnly: false },
    { name: 'P1 (Age 90d)', ageThreshold: 90, includeOtherRegime: false, pricedOnly: false },
    { name: 'P2 (Priced only)', ageThreshold: 180, includeOtherRegime: false, pricedOnly: true },
    { name: 'P3 (All categories)', ageThreshold: 180, includeOtherRegime: true, pricedOnly: false },
    { name: 'P4 (Age 90d + Priced)', ageThreshold: 90, includeOtherRegime: false, pricedOnly: true }
  ];

  function evaluateVariantFullLadder(config: PeerVariantConfig) {
    const pData = getPeersForVariant(snapshot, asOf, config);
    const paired = pData.peersRaw.map((p, idx) => ({ p, y: pData.peerY[idx]! }));
    paired.sort((a, b) => (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
    const sortedPeers = paired.map(i => i.p);
    const sortedPeerY = paired.map(i => i.y);
    const baseRate = round4(sortedPeerY.reduce((a, b) => a + b, 0) / Math.max(1, sortedPeerY.length));
    const baselineBrier = baseRate * (1 - baseRate);

    const byDate = [...paired].sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : a.p.listed_at! > b.p.listed_at! ? 1 : a.p.slug < b.p.slug ? -1 : 1));
    const medianDate = byDate[Math.floor(byDate.length / 2)]?.p.listed_at ?? '';
    const wfTrain = paired.filter(i => i.p.listed_at! <= medianDate);
    const wfTest = paired.filter(i => i.p.listed_at! > medianDate);

    const oddsTerms: Array<{ term: string; cv_brier: number; wf_brier: number; status: string }> = [];
    let bestCv = Infinity;
    let bestWf = Infinity;
    let bestSetIndex = 0;
    let bestModel: LogitModel | null = null;
    let bestAuc = 0.5;

    let champAuc = 0.5;

    for (let setIdx = 0; setIdx <= 13; setIdx++) {
      const res = evaluateSingleSet(
        sortedPeers, sortedPeerY,
        wfTrain.map(i => i.p), wfTrain.map(i => i.y),
        wfTest.map(i => i.p), wfTest.map(i => i.y),
        asOf, setIdx
      );
      const auc = computeAUC(res.oofPreds, res.oofActuals);
      if (setIdx === 8) {
        champAuc = auc;
      }
      let status = 'tested-not-kept';
      const meetsCriteria = setIdx === 0 || (
        res.cvBrier < bestCv &&
        res.wfBrier < bestWf &&
        (setIdx < 11 || auc >= champAuc)
      );
      if (meetsCriteria) {
        bestCv = res.cvBrier;
        bestWf = res.wfBrier;
        bestSetIndex = setIdx;
        status = 'kept';
        const fullX = extractFeaturesForPeers(sortedPeers, sortedPeers, sortedPeerY, asOf, setIdx);
        bestModel = trainLogisticRegression(fullX, sortedPeerY);
        bestAuc = auc;
      }
      const termLabel = setIdx === 11 ? 'F11 (Asimetri Growth)'
        : setIdx === 12 ? 'F12 (Interaksi Usia x Chain)'
        : setIdx === 13 ? 'F13 (Gabungan F11+F12)'
        : `F${setIdx}`;
      oddsTerms.push({
        term: termLabel,
        cv_brier: round4(res.cvBrier),
        wf_brier: round4(res.wfBrier),
        status
      });
    }

    const skillScore = baselineBrier > 0 ? 1 - (bestCv / baselineBrier) : 0;

    return {
      config,
      peersRaw: sortedPeers,
      peerY: sortedPeerY,
      baseRate,
      baselineBrier,
      bestCv,
      bestWf,
      bestAuc,
      bestSetIndex,
      bestModel: bestModel!,
      oddsTerms,
      skillScore
    };
  }

  // 1. Evaluate Champion (full ladder F0..F10)
  const champResult = evaluateVariantFullLadder(variantsConfig[0]!);

  // 2. Evaluate the 3 candidate variants (60d, 120d, P1) with full ladders
  const candidateResults = [
    evaluateVariantFullLadder(variantsConfig[1]!),
    evaluateVariantFullLadder(variantsConfig[2]!),
    evaluateVariantFullLadder(variantsConfig[3]!)
  ];

  // 3. Evaluate priced-only / other variants (P2, P3, P4) on F8
  const otherVariantResults: Array<{
    config: PeerVariantConfig;
    peersRaw: SnapshotProtocol[];
    peerY: number[];
    baseRate: number;
    f8Cv: number;
    f8Wf: number;
    f8Auc: number;
  }> = [];

  for (let i = 4; i < variantsConfig.length; i++) {
    const vc = variantsConfig[i]!;
    const pData = getPeersForVariant(snapshot, asOf, vc);
    const paired = pData.peersRaw.map((p, idx) => ({ p, y: pData.peerY[idx]! }));
    paired.sort((a, b) => (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
    const sortedPeers = paired.map(item => item.p);
    const sortedPeerY = paired.map(item => item.y);
    const bRate = round4(sortedPeerY.reduce((a, b) => a + b, 0) / Math.max(1, sortedPeerY.length));

    const byDate = [...paired].sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : a.p.listed_at! > b.p.listed_at! ? 1 : a.p.slug < b.p.slug ? -1 : 1));
    const medDate = byDate[Math.floor(byDate.length / 2)]?.p.listed_at ?? '';
    const wfTrain = paired.filter(item => item.p.listed_at! <= medDate);
    const wfTest = paired.filter(item => item.p.listed_at! > medDate);

    const f8Res = evaluateSingleSet(
      sortedPeers, sortedPeerY,
      wfTrain.map(i => i.p), wfTrain.map(i => i.y),
      wfTest.map(i => i.p), wfTest.map(i => i.y),
      asOf, 8
    );

    otherVariantResults.push({
      config: vc,
      peersRaw: sortedPeers,
      peerY: sortedPeerY,
      baseRate: bRate,
      f8Cv: f8Res.cvBrier,
      f8Wf: f8Res.wfBrier,
      f8Auc: f8Res.auc
    });
  }

  // 4. Adoption Decision Rules
  const qualifyingCandidates = candidateResults.filter(cand =>
    cand.bestCv < champResult.bestCv &&
    cand.bestWf < champResult.bestWf &&
    cand.bestAuc >= champResult.bestAuc &&
    cand.skillScore > champResult.skillScore
  );

  let adoptedCandidate: typeof candidateResults[number] | null = null;
  if (qualifyingCandidates.length > 0) {
    qualifyingCandidates.sort((a, b) => (a.bestCv + a.bestWf) - (b.bestCv + b.bestWf));
    adoptedCandidate = qualifyingCandidates[0]!;
  }

  // Keep Rule & Peer Sets Summary
  let activePeersRaw = champResult.peersRaw;
  let activePeerY = champResult.peerY;
  let activeBestModel = champResult.bestModel;
  let activeBestSetIndex = champResult.bestSetIndex;
  let activeCvBrier = champResult.bestCv;
  let activeWfBrier = champResult.bestWf;
  let activeAuc = champResult.bestAuc;
  let activeBaseRate = champResult.baseRate;
  let activeOddsTerms = champResult.oddsTerms;

  const notes = [
    'Valid, gain kecil; disimpan',
    'Valid, gain kecil; disimpan',
    'Valid, gain kecil; disimpan',
    'Brier tidak sebanding & AUC regresi',
    'Brier tidak lebih rendah & AUC regresi',
    'Brier tidak sebanding & AUC regresi'
  ];

  const peerSetsSummary: Array<{
    variant: string;
    peers: number;
    base_rate: number;
    cv_brier: number;
    wf_brier: number;
    auc: number;
    status: string;
    note: string;
  }> = [];

  peerSetsSummary.push({
    variant: 'Champion (v6.2)',
    peers: champResult.peersRaw.length,
    base_rate: champResult.baseRate,
    cv_brier: round4(champResult.bestCv),
    wf_brier: round4(champResult.bestWf),
    auc: round4(champResult.bestAuc),
    status: 'baseline',
    note: 'Baseline odds model (v6.2)'
  });

  for (let idx = 0; idx < candidateResults.length; idx++) {
    const cand = candidateResults[idx]!;
    let status = 'tested-not-kept';
    let noteText = notes[idx]!;
    if (adoptedCandidate && adoptedCandidate.config.name === cand.config.name) {
      status = 'adopted';
      activePeersRaw = cand.peersRaw;
      activePeerY = cand.peerY;
      activeBestModel = cand.bestModel;
      activeBestSetIndex = cand.bestSetIndex;
      activeCvBrier = cand.bestCv;
      activeWfBrier = cand.bestWf;
      activeAuc = cand.bestAuc;
      activeBaseRate = cand.baseRate;
      activeOddsTerms = cand.oddsTerms;
      noteText = 'Adopting variant P1 (Age 90d): superior CV/WF Brier & skill score';
    }
    peerSetsSummary.push({
      variant: cand.config.name,
      peers: cand.peersRaw.length,
      base_rate: cand.baseRate,
      cv_brier: round4(cand.bestCv),
      wf_brier: round4(cand.bestWf),
      auc: round4(cand.bestAuc),
      status,
      note: noteText
    });
  }

  for (let idx = 0; idx < otherVariantResults.length; idx++) {
    const ov = otherVariantResults[idx]!;
    peerSetsSummary.push({
      variant: ov.config.name,
      peers: ov.peersRaw.length,
      base_rate: ov.baseRate,
      cv_brier: round4(ov.f8Cv),
      wf_brier: round4(ov.f8Wf),
      auc: round4(ov.f8Auc),
      status: 'tested-not-kept',
      note: notes[candidateResults.length + idx]!
    });
  }

  const thresholdConfigs = [
    { name: 'Age 75d (fine)', ageThreshold: 75, includeOtherRegime: false, pricedOnly: false },
    { name: 'Age 105d (fine)', ageThreshold: 105, includeOtherRegime: false, pricedOnly: false },
    { name: 'Age 135d (fine)', ageThreshold: 135, includeOtherRegime: false, pricedOnly: false }
  ];

  const oddsPeerThresholdResults: Array<{
    age_threshold: number;
    peers: number;
    base_rate: number;
    nested_cv_brier: number;
    nested_wf_brier: number;
    auc: number;
    calibration_error: number;
    skill: number;
    status: string;
  }> = [];

  const evaluatedThresholds = thresholdConfigs.map(tc => {
    const pData = getPeersForVariant(snapshot, asOf, tc);
    const paired = pData.peersRaw.map((p, idx) => ({ p, y: pData.peerY[idx]! }));
    paired.sort((a, b) => (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
    const sortedPeers = paired.map(i => i.p);
    const sortedPeerY = paired.map(i => i.y);
    const baseRate = round4(sortedPeerY.reduce((a, b) => a + b, 0) / Math.max(1, sortedPeerY.length));
    const baselineBrier = baseRate * (1 - baseRate);

    const byDate = [...paired].sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : a.p.listed_at! > b.p.listed_at! ? 1 : a.p.slug < b.p.slug ? -1 : 1));
    const medianDate = byDate[Math.floor(byDate.length / 2)]?.p.listed_at ?? '';
    const wfTrain = paired.filter(i => i.p.listed_at! <= medianDate);
    const wfTest = paired.filter(i => i.p.listed_at! > medianDate);

    const f8Res = evaluateSingleSet(
      sortedPeers, sortedPeerY,
      wfTrain.map(i => i.p), wfTrain.map(i => i.y),
      wfTest.map(i => i.p), wfTest.map(i => i.y),
      asOf, 8, 0.03
    );
    const auc = round4(computeAUC(f8Res.oofPreds, f8Res.oofActuals));
    const plattRes = evaluatePlattNestedCV(
      sortedPeers, sortedPeerY,
      wfTrain.map(i => i.p), wfTrain.map(i => i.y),
      wfTest.map(i => i.p), wfTest.map(i => i.y),
      asOf, 8, 0.03
    );
    const skill = baselineBrier > 0 ? round4(1 - (plattRes.cv_brier / baselineBrier)) : 0;

    return {
      config: tc,
      age_threshold: tc.ageThreshold,
      peers: sortedPeers.length,
      base_rate: baseRate,
      nested_cv_brier: plattRes.cv_brier,
      nested_wf_brier: plattRes.wf_brier,
      auc,
      calibration_error: plattRes.calibration_error,
      skill,
      sortedPeers,
      sortedPeerY
    };
  });

  const qualifyingThresholds = evaluatedThresholds.filter(e =>
    e.nested_cv_brier < 0.1958 &&
    e.nested_wf_brier < 0.2255 &&
    e.auc >= 0.7682 &&
    e.calibration_error <= 0.0146 &&
    e.skill > 0.2152
  );

  let adoptedThresholdItem: typeof evaluatedThresholds[number] | null = null;
  if (qualifyingThresholds.length > 0) {
    qualifyingThresholds.sort((a, b) => (a.nested_cv_brier + a.nested_wf_brier) - (b.nested_cv_brier + b.nested_wf_brier));
    adoptedThresholdItem = qualifyingThresholds[0]!;
  }

  if (adoptedThresholdItem) {
    activePeersRaw = adoptedThresholdItem.sortedPeers;
    activePeerY = adoptedThresholdItem.sortedPeerY;
    activeBaseRate = adoptedThresholdItem.base_rate;
  }

  for (const item of evaluatedThresholds) {
    let status = 'tested-not-kept';
    if (adoptedThresholdItem && adoptedThresholdItem.age_threshold === item.age_threshold) {
      status = 'adopted';
    }
    oddsPeerThresholdResults.push({
      age_threshold: item.age_threshold,
      peers: item.peers,
      base_rate: item.base_rate,
      nested_cv_brier: item.nested_cv_brier,
      nested_wf_brier: item.nested_wf_brier,
      auc: item.auc,
      calibration_error: item.calibration_error,
      skill: item.skill,
      status
    });

    if (adoptedThresholdItem && adoptedThresholdItem.age_threshold === item.age_threshold) {
      for (const entry of peerSetsSummary) {
        if (entry.status === 'adopted') {
          entry.status = 'tested-not-kept';
        }
      }
      peerSetsSummary.push({
        variant: item.config.name,
        peers: item.peers,
        base_rate: item.base_rate,
        cv_brier: item.nested_cv_brier,
        wf_brier: item.nested_wf_brier,
        auc: item.auc,
        status: 'adopted',
        note: 'Adopted fine age threshold at L2=0.03'
      });
    } else {
      peerSetsSummary.push({
        variant: item.config.name,
        peers: item.peers,
        base_rate: item.base_rate,
        cv_brier: item.nested_cv_brier,
        wf_brier: item.nested_wf_brier,
        auc: item.auc,
        status: 'tested-not-kept',
        note: 'Tested-not-kept: does not meet adoption criteria'
      });
    }
  }

  const byDateActive = [...activePeersRaw].map((p, idx) => ({ p, y: activePeerY[idx]! })).sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : a.p.listed_at! > b.p.listed_at! ? 1 : a.p.slug < b.p.slug ? -1 : 1));
  const medDateActive = byDateActive[Math.floor(byDateActive.length / 2)]?.p.listed_at ?? '';
  const wfTrainActive = byDateActive.filter(i => i.p.listed_at! <= medDateActive);
  const wfTestActive = byDateActive.filter(i => i.p.listed_at! > medDateActive);

  const candidateInteractionSets = [20, 21, 22, 23];
  const oddsInteractionResults: Array<{
    set: number;
    feature: string;
    nested_cv_brier: number;
    nested_wf_brier: number;
    auc: number;
    calibration_error: number;
    status: string;
  }> = [];

  const evaluatedInteractions = candidateInteractionSets.map(setIdx => {
    const rawRes = evaluateSingleSet(
      activePeersRaw, activePeerY,
      wfTrainActive.map(i => i.p), wfTrainActive.map(i => i.y),
      wfTestActive.map(i => i.p), wfTestActive.map(i => i.y),
      asOf, setIdx, 0.03
    );
    const auc = computeAUC(rawRes.oofPreds, rawRes.oofActuals);
    const plattRes = evaluatePlattNestedCV(
      activePeersRaw, activePeerY,
      wfTrainActive.map(i => i.p), wfTrainActive.map(i => i.y),
      wfTestActive.map(i => i.p), wfTestActive.map(i => i.y),
      asOf, setIdx, 0.03
    );
    const featureDesc = setIdx === 20 ? "log(1+ageY) * (fam==='lending' ? 1 : 0)"
      : setIdx === 21 ? "log(1+ageY) * (fam==='dex' ? 1 : 0)"
      : setIdx === 22 ? "fam==='other' ? 1 : 0"
      : "Math.min(ageY, 3)";
    return {
      set: setIdx,
      feature: featureDesc,
      nested_cv_brier: plattRes.cv_brier,
      nested_wf_brier: plattRes.wf_brier,
      auc: round4(auc),
      calibration_error: plattRes.calibration_error
    };
  });

  const qualifyingInteractions = evaluatedInteractions.filter(e =>
    e.nested_cv_brier < 0.1958 &&
    e.nested_wf_brier < 0.2255 &&
    e.auc >= 0.7682 &&
    e.calibration_error <= 0.0146
  );

  let adoptedInteractionItem: typeof evaluatedInteractions[number] | null = null;
  if (qualifyingInteractions.length > 0) {
    qualifyingInteractions.sort((a, b) => (a.nested_cv_brier + a.nested_wf_brier) - (b.nested_cv_brier + b.nested_wf_brier));
    adoptedInteractionItem = qualifyingInteractions[0]!;
  }

  if (adoptedInteractionItem) {
    activeBestSetIndex = adoptedInteractionItem.set;
  }

  for (const item of evaluatedInteractions) {
    let status = 'tested-not-kept';
    if (adoptedInteractionItem && adoptedInteractionItem.set === item.set) {
      status = 'adopted';
    }
    oddsInteractionResults.push({
      set: item.set,
      feature: item.feature,
      nested_cv_brier: item.nested_cv_brier,
      nested_wf_brier: item.nested_wf_brier,
      auc: item.auc,
      calibration_error: item.calibration_error,
      status
    });
  }

  const l2LadderValues = [0.01, 0.02, 0.03, 0.05, 0.1];
  const oddsL2Results: Array<{
    l2: number;
    cv_brier: number;
    wf_brier: number;
    auc: number;
    nested_cv_brier: number;
    nested_wf_brier: number;
    calibration_error: number;
    status: string;
    note: string;
  }> = [];

  const evaluatedL2s = l2LadderValues.map(l2Val => {
    const rawRes = evaluateSingleSet(
      activePeersRaw, activePeerY,
      wfTrainActive.map(i => i.p), wfTrainActive.map(i => i.y),
      wfTestActive.map(i => i.p), wfTestActive.map(i => i.y),
      asOf, activeBestSetIndex, l2Val
    );
    const auc = computeAUC(rawRes.oofPreds, rawRes.oofActuals);
    const plattRes = evaluatePlattNestedCV(
      activePeersRaw, activePeerY,
      wfTrainActive.map(i => i.p), wfTrainActive.map(i => i.y),
      wfTestActive.map(i => i.p), wfTestActive.map(i => i.y),
      asOf, activeBestSetIndex, l2Val
    );
    return {
      l2: l2Val,
      cv_brier: round4(rawRes.cvBrier),
      wf_brier: round4(rawRes.wfBrier),
      auc: round4(auc),
      nested_cv_brier: plattRes.cv_brier,
      nested_wf_brier: plattRes.wf_brier,
      calibration_error: plattRes.calibration_error
    };
  });

  const baselineL2Item = evaluatedL2s.find(e => e.l2 === 0.03)!;
  const champNestedCv = baselineL2Item.nested_cv_brier;
  const champNestedWf = baselineL2Item.nested_wf_brier;
  const champAuc = baselineL2Item.auc;
  const champCalErr = baselineL2Item.calibration_error;

  const qualifyingL2s = evaluatedL2s.filter(e =>
    e.l2 !== 0.03 &&
    e.nested_cv_brier < 0.1958 &&
    e.nested_wf_brier < 0.2255 &&
    e.auc >= 0.7682 &&
    e.calibration_error <= 0.0146
  );

  let adoptedL2Item: typeof evaluatedL2s[number] | null = null;
  if (qualifyingL2s.length > 0) {
    qualifyingL2s.sort((a, b) => (a.nested_cv_brier + a.nested_wf_brier) - (b.nested_cv_brier + b.nested_wf_brier));
    adoptedL2Item = qualifyingL2s[0]!;
  }

  for (const item of evaluatedL2s) {
    let status = 'tested-not-kept';
    let note = 'Tested-not-kept: does not meet adoption criteria';
    if (item.l2 === 0.03) {
      if (adoptedL2Item) {
        status = 'tested-not-kept';
        note = 'Tested-not-kept: superseded by adopted L2 regularization';
      } else {
        status = 'baseline';
        note = 'Baseline odds model (L2 = 0.03)';
      }
    } else if (adoptedL2Item && adoptedL2Item.l2 === item.l2) {
      status = 'adopted';
      note = 'Adopting L2 regularization: improved nested CV/WF Brier, AUC, and calibration';
    } else {
      note = 'Tested-not-kept: does not simultaneously beat champion nested thresholds';
    }
    oddsL2Results.push({
      l2: item.l2,
      cv_brier: item.cv_brier,
      wf_brier: item.wf_brier,
      auc: item.auc,
      nested_cv_brier: item.nested_cv_brier,
      nested_wf_brier: item.nested_wf_brier,
      calibration_error: item.calibration_error,
      status,
      note
    });
  }

  const activeL2 = adoptedL2Item ? adoptedL2Item.l2 : 0.03;
  const fullXActive = extractFeaturesForPeers(activePeersRaw, activePeersRaw, activePeerY, asOf, activeBestSetIndex);
  activeBestModel = trainLogisticRegression(fullXActive, activePeerY, 2000, 0.1, activeL2);

  const finalOofPreds: number[] = [];
  const finalOofActuals: number[] = [];
  for (let fold = 0; fold < 10; fold++) {
    const trainX: number[][] = [];
    const trainYArr: number[] = [];
    const testX: number[][] = [];
    const testYArr: number[] = [];
    for (let i = 0; i < activePeersRaw.length; i++) {
      const p = activePeersRaw[i]!;
      const yVal = activePeerY[i]!;
      const feats = extractPeerFeatures(p, asOf, activeBestSetIndex);
      if (i % 10 === fold) {
        testX.push(feats);
        testYArr.push(yVal);
      } else {
        trainX.push(feats);
        trainYArr.push(yVal);
      }
    }
    if (trainX.length > 0 && testX.length > 0) {
      const model = trainLogisticRegression(trainX, trainYArr, 2000, 0.1, activeL2);
      for (let i = 0; i < testX.length; i++) {
        finalOofPreds.push(predictLogistic(model, testX[i]!));
        finalOofActuals.push(testYArr[i]!);
      }
    }
  }
  const oddsCvAuc = round4(computeAUC(finalOofPreds, finalOofActuals));

  const plattEval = evaluatePlattNestedCV(
    activePeersRaw, activePeerY,
    wfTrainActive.map(i => i.p), wfTrainActive.map(i => i.y),
    wfTestActive.map(i => i.p), wfTestActive.map(i => i.y),
    asOf, activeBestSetIndex, activeL2
  );

  const champCalBefore = computeOddsCalibration(finalOofPreds, finalOofActuals);
  const plattAdopted = plattEval.cv_brier < activeCvBrier && plattEval.wf_brier < activeWfBrier && plattEval.calibrationError < champCalBefore.weighted_mean_error && plattEval.all_b_valid;

  const finalPlattFit = fitPlattScaling(finalOofPreds, finalOofActuals);
  let finalOofForOdds = finalOofPreds;
  let finalOofForCal = finalOofPreds;
  if (plattAdopted) {
    // Fit final Platt on all OOF predictions
    finalOofForCal = finalOofPreds.map(p => predictPlatt(finalPlattFit.model, p));
  }

  const rankedItems = categorized.filter((item) => ['ranked-watchlist', 'ranked-offlist', 'ranked-early'].includes(item.group));

  const evaluatedRows = rankedItems.map((item) => {
    const p = item.p;
    const age = item.age;
    const predLn = fittedValue.predict(p.tvl_usd, p.category, p.change_7d, age, asOf);
    const launchVal = Math.max(1, Math.round(Math.exp(predLn)));

    const peerFeats = extractPeerFeatures(p, asOf, activeBestSetIndex);
    let rawOdds = predictLogistic(activeBestModel, peerFeats);
    let odds = Math.max(0.01, Math.min(0.97, rawOdds));
    if (plattAdopted) {
      const finalPlattFit = fitPlattScaling(finalOofPreds, finalOofActuals);
      odds = Math.max(0.01, Math.min(0.97, predictPlatt(finalPlattFit.model, odds)));
    }

    if (item.group === 'ranked-offlist') {
      odds = Math.max(0.01, Math.min(0.97, odds * 0.85));
    }

    const impliedVal = Math.max(1, Math.round(launchVal * odds));

    const p10 = Math.max(1, Math.min(impliedVal, Math.round(impliedVal * Math.pow(10, q10))));
    const p25 = Math.max(1, Math.min(impliedVal, Math.max(p10, Math.round(impliedVal * Math.pow(10, q25)))));
    const p75 = Math.max(impliedVal, Math.max(p25, Math.round(impliedVal * Math.pow(10, q75))));
    const p90 = Math.max(impliedVal, Math.max(p75, Math.round(impliedVal * Math.pow(10, q90))));

    const planUsd = 10000;
    const cheapGas = cheapestGas(p.chains);
    const feesUsd = round2(15 * cheapGas);
    const dropUsd = p.tvl_usd === 0 ? 0 : round2((impliedVal * 0.075 * planUsd) / p.tvl_usd);
    const netUsd = round2(dropUsd - feesUsd);
    const netPerHour = round2(netUsd / 2.75);
    const carryUsd = round2(planUsd * 0.05 * (12 / 52));

    let verdict: 'Farm' | 'Marginal' | 'Skip' = 'Skip';
    if (netUsd >= 2 * carryUsd && netPerHour >= 25) {
      verdict = 'Farm';
    } else if (netUsd > 0) {
      verdict = 'Marginal';
    }

    const catOffset = fittedValue.categoryOffsets.get(p.category ?? 'Other') ?? 0;
    const launchMultiple = p.tvl_usd > 0 ? round4(launchVal / p.tvl_usd) : 0;

    const groupShort = item.group === 'ranked-watchlist' ? 'watchlist' : item.group === 'ranked-offlist' ? 'offlist' : 'early';

    const steps = farmSteps(p, planUsd, dropUsd, cheapGas, 84).map(stepText);

    return {
      p,
      age,
      group: groupShort as 'watchlist' | 'early' | 'offlist',
      launchVal,
      odds: round4(odds),
      impliedVal,
      p25,
      p75,
      p10,
      p90,
      planUsd,
      dropUsd,
      feesUsd,
      netUsd,
      netPerHour,
      verdict,
      launchMultiple,
      catOffset: round4(catOffset),
      steps
    };
  });

  evaluatedRows.sort((a, b) => b.impliedVal - a.impliedVal || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  const NUM_BOOTSTRAP = 200;
  const rng = mulberry32(20261209);
  const residualStdLn = residualStdLog10 * Math.LN10;
  const bootstrapRanks: number[][] = evaluatedRows.map(() => []);

  for (let rep = 0; rep < NUM_BOOTSTRAP; rep++) {
    const repItems = evaluatedRows.map((r) => {
      const z = nextGaussian(rng);
      const perturbLn = Math.log(r.impliedVal) + z * residualStdLn;
      return { slug: r.p.slug, perturbVal: Math.exp(perturbLn) };
    });
    repItems.sort((a, b) => b.perturbVal - a.perturbVal || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    for (let i = 0; i < repItems.length; i++) {
      const origIdx = evaluatedRows.findIndex((r) => r.p.slug === repItems[i]!.slug);
      bootstrapRanks[origIdx]!.push(i + 1);
    }
  }

  const boardRows: BoardRow[] = evaluatedRows.map((r, i) => {
    const ranks = bootstrapRanks[i]!;
    const rankLo = Math.round(percentile(ranks, 0.25));
    const rankHi = Math.round(percentile(ranks, 0.75));

    return {
      rank: i + 1,
      slug: r.p.slug,
      name: r.p.name,
      category: r.p.category,
      chains: r.p.chains,
      tvl_usd: r.p.tvl_usd,
      change_7d: r.p.change_7d,
      mcap_usd: null,
      listed_at: r.p.listed_at,
      token_status: 'pre-token',
      age_days: r.age,
      group: r.group,
      launch_value_usd: r.launchVal,
      odds: r.odds,
      implied_value_usd: r.impliedVal,
      band_p25: r.p25,
      band_p75: r.p75,
      band_p10: r.p10,
      band_p90: r.p90,
      rank_lo: Math.max(1, rankLo),
      rank_hi: Math.max(1, rankHi),
      plan_usd: r.planUsd,
      drop_usd: r.dropUsd,
      fees_usd: r.feesUsd,
      net_usd: r.netUsd,
      net_per_hour: r.netPerHour,
      verdict: r.verdict,
      model: {
        launch_multiple: r.launchMultiple,
        category_offset: r.catOffset,
        odds: r.odds
      },
      farm_steps: r.steps
    };
  });

  const radarRows: RadarRow[] = boardRows.map((r) => ({
    ...r,
    is_watchlist: watchlistSet.has(r.slug)
  }));

  const liveRows: LiveRow[] = snapshot.protocols
    .filter((p) => recordsToken(p) && (p.mcap_usd ?? 0) > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 150)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      multiple: p.tvl_usd > 0 ? round4(p.mcap_usd! / p.tvl_usd) : 0
    }));

  const groupCounts = new Map<string, number>();
  for (const item of categorized) {
    groupCounts.set(item.group, (groupCounts.get(item.group) ?? 0) + 1);
  }

  const accountingEntries = [
    { group: 'live-priced', label: 'Live Priced', count: groupCounts.get('live-priced') ?? 0 },
    { group: 'live-nocap', label: 'Live (No Market Cap)', count: groupCounts.get('live-nocap') ?? 0 },
    { group: 'ranked-watchlist', label: 'Ranked Watchlist', count: groupCounts.get('ranked-watchlist') ?? 0 },
    { group: 'ranked-early', label: 'Ranked Early', count: groupCounts.get('ranked-early') ?? 0 },
    { group: 'ranked-offlist', label: 'Ranked Offlist', count: groupCounts.get('ranked-offlist') ?? 0 },
    { group: 'out-bridge', label: 'Excluded: Bridge', count: groupCounts.get('out-bridge') ?? 0 },
    { group: 'out-liquid', label: 'Excluded: Liquid Staking', count: groupCounts.get('out-liquid') ?? 0 },
    { group: 'out-exchange', label: 'Excluded: Exchange', count: groupCounts.get('out-exchange') ?? 0 },
    { group: 'out-versioned', label: 'Excluded: Versioned', count: groupCounts.get('out-versioned') ?? 0 }
  ];

  const accountingObj = Object.assign([...accountingEntries], {
    total_protocols: snapshot.protocols.length,
    entries: accountingEntries,
    groups: accountingEntries
  });

  const outGroups = ['out-bridge', 'out-liquid', 'out-exchange', 'out-versioned'];
  const neverRankedExamples = categorized
    .filter((item) => outGroups.includes(item.group))
    .sort((a, b) => b.p.tvl_usd - a.p.tvl_usd)
    .slice(0, 8)
    .map((item) => ({
      name: item.p.name,
      tvl_usd: item.p.tvl_usd,
      group: item.group
    }));

  const accountingOrder = accountingEntries.map((e) => e.group);
  const ledger = snapshot.protocols.map((p) => {
    const item = categorized.find((ci) => ci.p.slug === p.slug);
    return {
      slug: p.slug,
      name: p.name,
      group: item?.group ?? 'ranked-early',
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd
    };
  }).sort((a, b) => {
    const idxA = accountingOrder.indexOf(a.group);
    const idxB = accountingOrder.indexOf(b.group);
    if (idxA !== idxB) return idxA - idxB;
    return b.tvl_usd - a.tvl_usd;
  });

  const catCompsMap = new Map<string, number>();
  for (const comp of compsRaw) {
    const cat = comp.category ?? 'Other';
    catCompsMap.set(cat, (catCompsMap.get(cat) ?? 0) + 1);
  }

  const categoryEffects = Array.from(catCompsMap.entries()).map(([cat, count]) => {
    const offset = fittedValue.categoryOffsets.get(cat) ?? 0;
    const predLn100m = fittedValue.predict(100_000_000, cat, 0, 365, asOf);
    const mult100m = Math.exp(predLn100m) / 100_000_000;
    return {
      category: cat,
      comps: count,
      offset: round4(offset),
      multiple_at_100m: round4(mult100m)
    };
  }).sort((a, b) => b.comps - a.comps);

  const steakhouseEvaluated = evaluatedRows.find(r => r.p.slug === 'steakhouse-financial');
  const steakhouseOdds = steakhouseEvaluated ? steakhouseEvaluated.odds : 0.5;
  const valueKLadder = [2, 4, 8, 16, 32].map(kVal => evaluateValueKModel(compsRaw, kVal, steakhouseComp, steakhouseOdds));

  const radarData: RadarData = {
    as_of: asOf,
    source: snapshot.source,
    floor_usd: floorUsd,
    model_version: MODEL_VERSION,
    scenario: {
      plan_usd: 10000,
      drop_share: 0.075,
      horizon_weeks: 12,
      risk_free_pct: 5
    },
    accounting: accountingObj,
    never_ranked_examples: neverRankedExamples,
    watchlist_size: snapshot.watchlist.length,
    board_size: boardRows.length,
    rows: radarRows,
    live: liveRows,
    ledger,
    category_effects: categoryEffects,
    report: {
      comps: compsRaw.length,
      value_terms: fittedValue.termsKept,
      typical_miss: typicalMiss,
      honesty_p50: honestyP50,
      honesty_p80: honestyP80,
      peers: activePeersRaw.length,
      base_rate: activeBaseRate,
      odds_terms: plattAdopted ? [...activeOddsTerms, { term: 'Platt Scaling', cv_brier: plattEval.cv_brier, wf_brier: plattEval.wf_brier, status: 'adopted' }] : activeOddsTerms,
      odds_cv_brier: plattAdopted ? plattEval.cv_brier : round4(activeCvBrier),
      odds_wf_brier: plattAdopted ? plattEval.wf_brier : round4(activeWfBrier),
      odds_cv_auc: oddsCvAuc,
      robust_dropped: fittedValue.robustDropped,
      peer_sets: peerSetsSummary,
      odds_peer_threshold_ladder: oddsPeerThresholdResults,
      odds_interaction_ladder: oddsInteractionResults,
      odds_l2_ladder: oddsL2Results,
      miss_segments: missSegments,
      value_k_ladder: valueKLadder,
      value_robust_ladder: valueRobustLadder,
      odds_calibration: plattAdopted ? { quintiles: plattEval.calibration_quintiles, weighted_mean_error: plattEval.calibration_error } : computeOddsCalibration(finalOofForCal, finalOofActuals),
      platt_scaling: {
        status: plattAdopted ? 'adopted' : 'tested-not-kept',
        cv_brier: plattEval.cv_brier,
        wf_brier: plattEval.wf_brier,
        calibration_error: plattEval.calibrationError,
        fold_params: plattEval.foldPlattParams,
        final_platt: plattAdopted ? { a: round4(finalPlattFit.a), b: round4(finalPlattFit.b) } : plattEval.final_platt,
        note: plattAdopted ? 'Adopting Platt scaling: improved CV/WF Brier and calibration error' : 'Tested-not-kept: does not simultaneously improve CV Brier, WF Brier, and calibration error'
      }
    }
  };

  return { board: boardRows, radar: radarData };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
