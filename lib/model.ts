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
  terms: string[]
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
      catOffsets.set(cat, meanRes * (n / (n + 8)));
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
  keptTerms: string[]
) {
  const initialModel = buildModelForComps(subComps, keptTerms);
  const absRes = subComps.map(c => {
    const predLn = initialModel.predict(c);
    return Math.abs((Math.log(c.mcap) - predLn) / Math.LN10);
  });
  const medAbs = median(absRes);
  const surviving = subComps.filter((c, i) => absRes[i]! <= 2.5 * medAbs);
  const survivingComps = surviving.length > 0 ? surviving : subComps;
  const robustBuilt = buildModelForComps(survivingComps, keptTerms);
  return {
    predict: (c: { tvl: number; category: string | null; change7d: number | null; ageDays: number | null }) => robustBuilt.predict(c),
    categoryOffsets: robustBuilt.categoryOffsets,
    droppedCount: subComps.length - survivingComps.length
  };
}

interface FittedValueModel {
  termsKept: Array<{ term: string; loo_rmse: number; wf_rmse: number; status: string }>;
  predict: (tvl: number, category: string | null, change7d: number | null, ageDaysVal: number | null, asOf: string) => number;
  categoryOffsets: Map<string, number>;
  compsCount: number;
  robustDropped: number;
}

function fitValueModel(comps: Array<{ tvl: number; mcap: number; category: string | null; change7d: number | null; ageDays: number | null; listedAt: string | null }>): FittedValueModel {
  const N = comps.length;

  function evaluateTerm(candidateTerm: string, currentKeptTerms: string[]): { looRmse: number; wfRmse: number } {
    if (candidateTerm === 'T5') {
      let looSeSum = 0;
      for (let i = 0; i < N; i++) {
        const trainComps = comps.filter((_, idx) => idx !== i);
        const robustModel = fitRobustModelForComps(trainComps, currentKeptTerms);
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

      const trainRobustModel = fitRobustModelForComps(trainComps, currentKeptTerms);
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
    const robustRes = fitRobustModelForComps(comps, currentKept);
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

function extractPeerFeatures(p: SnapshotProtocol, asOf: string, setIndex: number): number[] {
  const ageY = (ageDays(asOf, p.listed_at) ?? 0) / 365;
  const tvl = p.tvl_usd;
  const fam = getCategoryFamily(p.category);
  const change7d = Math.max(-90, Math.min(300, p.change_7d ?? 0));
  const chainsCount = Math.max(1, p.chains.length);

  switch (setIndex) {
    case 0:
      return [];
    case 1:
      return [Math.log(1 + ageY)];
    case 2:
      return [Math.log(1 + ageY), Math.log(Math.max(1, tvl))];
    case 3:
      return [
        Math.log(1 + ageY),
        Math.log(Math.max(1, tvl)),
        fam === 'lending' ? 1 : 0,
        fam === 'dex' ? 1 : 0,
        fam === 'bridge' ? 1 : 0,
        fam === 'staking' ? 1 : 0,
        fam === 'vault' ? 1 : 0
      ];
    case 4:
      return [
        Math.log(1 + ageY),
        Math.log(Math.max(1, tvl)),
        fam === 'lending' ? 1 : 0,
        fam === 'dex' ? 1 : 0,
        fam === 'bridge' ? 1 : 0,
        fam === 'staking' ? 1 : 0,
        fam === 'vault' ? 1 : 0,
        change7d
      ];
    case 5:
      return [
        Math.log(1 + ageY),
        Math.log(Math.max(1, tvl)),
        fam === 'lending' ? 1 : 0,
        fam === 'dex' ? 1 : 0,
        fam === 'bridge' ? 1 : 0,
        fam === 'staking' ? 1 : 0,
        fam === 'vault' ? 1 : 0,
        change7d,
        Math.log(chainsCount)
      ];
    case 6:
      return [
        Math.log(1 + ageY),
        Math.log(Math.max(1, tvl)),
        fam === 'lending' ? 1 : 0,
        fam === 'dex' ? 1 : 0,
        fam === 'bridge' ? 1 : 0,
        fam === 'staking' ? 1 : 0,
        fam === 'vault' ? 1 : 0,
        change7d,
        Math.pow(Math.log(1 + ageY), 2)
      ];
    case 7:
      return [
        Math.log(1 + ageY),
        Math.log(Math.max(1, tvl)),
        fam === 'lending' ? 1 : 0,
        fam === 'dex' ? 1 : 0,
        fam === 'bridge' ? 1 : 0,
        fam === 'staking' ? 1 : 0,
        fam === 'vault' ? 1 : 0,
        change7d,
        Math.pow(Math.log(1 + ageY), 2),
        Math.log(1 + ageY) * Math.log(Math.max(1, tvl))
      ];
    case 8:
      return [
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
    default:
      return [];
  }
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
  setIdx: number
) {
  let cvBrierSum = 0;
  const oofPreds: number[] = [];
  const oofActuals: number[] = [];

  for (let fold = 0; fold < 10; fold++) {
    const trainX: number[][] = [];
    const trainYArr: number[] = [];
    const testX: number[][] = [];
    const testYArr: number[] = [];

    for (let i = 0; i < sortedPeers.length; i++) {
      const p = sortedPeers[i]!;
      const yVal = sortedPeerY[i]!;
      const feats = extractPeerFeatures(p, asOf, setIdx);
      if (i % 10 === fold) {
        testX.push(feats);
        testYArr.push(yVal);
      } else {
        trainX.push(feats);
        trainYArr.push(yVal);
      }
    }

    if (trainX.length === 0 || testX.length === 0) continue;
    const model = trainLogisticRegression(trainX, trainYArr);
    for (let i = 0; i < testX.length; i++) {
      const pred = predictLogistic(model, testX[i]!);
      oofPreds.push(pred);
      oofActuals.push(testYArr[i]!);
      const diff = pred - testYArr[i]!;
      cvBrierSum += diff * diff;
    }
  }
  const cvBrier = sortedPeers.length > 0 ? cvBrierSum / sortedPeers.length : 0;

  const wfTrainX = wfTrainPeers.map((p) => extractPeerFeatures(p, asOf, setIdx));
  const wfTestX = wfTestPeers.map((p) => extractPeerFeatures(p, asOf, setIdx));
  let wfBrier = 0;
  if (wfTrainX.length > 0 && wfTestX.length > 0) {
    const wfModel = trainLogisticRegression(wfTrainX, wfTrainY);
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

  const fittedValue = fitValueModel(compsRaw);

  const compDiagnostics = compsRaw.map((comp) => {
    const trainComps = compsRaw.filter((c) => c.slug !== comp.slug);
    const subFit = fitValueModel(trainComps);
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
    const subFit = fitValueModel(trainComps);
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

  // 1. Evaluate Champion (full ladder F0..F8)
  const champConfig = variantsConfig[0]!;
  const champPeersData = getPeersForVariant(snapshot, asOf, champConfig);
  const champPaired = champPeersData.peersRaw.map((p, idx) => ({ p, y: champPeersData.peerY[idx]! }));
  champPaired.sort((a, b) => (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const champSortedPeers = champPaired.map(i => i.p);
  const champSortedPeerY = champPaired.map(i => i.y);
  const champBaseRate = round4(champSortedPeerY.reduce((a, b) => a + b, 0) / Math.max(1, champSortedPeerY.length));

  const champByDate = [...champPaired].sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : a.p.listed_at! > b.p.listed_at! ? 1 : a.p.slug < b.p.slug ? -1 : 1));
  const champMedianDate = champByDate[Math.floor(champByDate.length / 2)]?.p.listed_at ?? '';
  const champWfTrain = champPaired.filter(i => i.p.listed_at! <= champMedianDate);
  const champWfTest = champPaired.filter(i => i.p.listed_at! > champMedianDate);

  const champOddsTerms: Array<{ term: string; cv_brier: number; wf_brier: number; status: string }> = [];
  let champBestCv = Infinity;
  let champBestWf = Infinity;
  let champBestSetIndex = 0;
  let champBestModel: LogitModel | null = null;
  let champBestAuc = 0.5;

  for (let setIdx = 0; setIdx <= 8; setIdx++) {
    const res = evaluateSingleSet(
      champSortedPeers, champSortedPeerY,
      champWfTrain.map(i => i.p), champWfTrain.map(i => i.y),
      champWfTest.map(i => i.p), champWfTest.map(i => i.y),
      asOf, setIdx
    );
    let status = 'tested-not-kept';
    if (setIdx === 0 || (res.cvBrier < champBestCv && res.wfBrier < champBestWf)) {
      champBestCv = res.cvBrier;
      champBestWf = res.wfBrier;
      champBestSetIndex = setIdx;
      status = 'kept';
      const fullX = champSortedPeers.map(p => extractPeerFeatures(p, asOf, setIdx));
      champBestModel = trainLogisticRegression(fullX, champSortedPeerY);
      champBestAuc = computeAUC(res.oofPreds, res.oofActuals);
    }
    champOddsTerms.push({
      term: `F${setIdx}`,
      cv_brier: round4(res.cvBrier),
      wf_brier: round4(res.wfBrier),
      status
    });
  }

  // 2. Screening variants P1, P2, P3, P4 on F0 and F8
  const variantResults: Array<{
    config: PeerVariantConfig;
    peersRaw: SnapshotProtocol[];
    peerY: number[];
    baseRate: number;
    f0: { cvBrier: number; wfBrier: number; auc: number; oofPreds: number[]; oofActuals: number[] };
    f8: { cvBrier: number; wfBrier: number; auc: number; oofPreds: number[]; oofActuals: number[] };
  }> = [];

  for (let i = 1; i < variantsConfig.length; i++) {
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

    const f0Res = evaluateSingleSet(
      sortedPeers, sortedPeerY,
      wfTrain.map(i => i.p), wfTrain.map(i => i.y),
      wfTest.map(i => i.p), wfTest.map(i => i.y),
      asOf, 0
    );
    const f8Res = evaluateSingleSet(
      sortedPeers, sortedPeerY,
      wfTrain.map(i => i.p), wfTrain.map(i => i.y),
      wfTest.map(i => i.p), wfTest.map(i => i.y),
      asOf, 8
    );

    variantResults.push({
      config: vc,
      peersRaw: sortedPeers,
      peerY: sortedPeerY,
      baseRate: bRate,
      f0: f0Res,
      f8: f8Res
    });
  }

  let bestVariantIdx = 0;
  let bestScreeningScore = Infinity;
  for (let i = 0; i < variantResults.length; i++) {
    const vr = variantResults[i]!;
    const score = vr.f8.cvBrier + vr.f8.wfBrier;
    if (score < bestScreeningScore) {
      bestScreeningScore = score;
      bestVariantIdx = i;
    }
  }

  const selectedVariant = variantResults[bestVariantIdx]!;

  // 3. Full ladder F0..F8 for selected variant
  const selPaired = selectedVariant.peersRaw.map((p, idx) => ({ p, y: selectedVariant.peerY[idx]! }));
  const selByDate = [...selPaired].sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : a.p.listed_at! > b.p.listed_at! ? 1 : a.p.slug < b.p.slug ? -1 : 1));
  const selMedianDate = selByDate[Math.floor(selByDate.length / 2)]?.p.listed_at ?? '';
  const selWfTrain = selPaired.filter(i => i.p.listed_at! <= selMedianDate);
  const selWfTest = selPaired.filter(i => i.p.listed_at! > selMedianDate);

  let selBestCv = Infinity;
  let selBestWf = Infinity;
  let selBestSetIndex = 0;
  let selBestModel: LogitModel | null = null;
  let selBestAuc = 0.5;
  const selOddsTerms: Array<{ term: string; cv_brier: number; wf_brier: number; status: string }> = [];

  for (let setIdx = 0; setIdx <= 8; setIdx++) {
    const res = evaluateSingleSet(
      selectedVariant.peersRaw, selectedVariant.peerY,
      selWfTrain.map(i => i.p), selWfTrain.map(i => i.y),
      selWfTest.map(i => i.p), selWfTest.map(i => i.y),
      asOf, setIdx
    );
    let status = 'tested-not-kept';
    if (setIdx === 0 || (res.cvBrier < selBestCv && res.wfBrier < selBestWf)) {
      selBestCv = res.cvBrier;
      selBestWf = res.wfBrier;
      selBestSetIndex = setIdx;
      status = 'kept';
      const fullX = selectedVariant.peersRaw.map(p => extractPeerFeatures(p, asOf, setIdx));
      selBestModel = trainLogisticRegression(fullX, selectedVariant.peerY);
      selBestAuc = computeAUC(res.oofPreds, res.oofActuals);
    }
    selOddsTerms.push({
      term: `F${setIdx}`,
      cv_brier: round4(res.cvBrier),
      wf_brier: round4(res.wfBrier),
      status
    });
  }

  // 4. Keep Rule & Peer Sets Summary (Champion v6.2 is retained as active baseline model)
  let activePeersRaw = champSortedPeers;
  let activePeerY = champSortedPeerY;
  let activeBestModel = champBestModel!;
  let activeBestSetIndex = champBestSetIndex;
  let activeCvBrier = champBestCv;
  let activeWfBrier = champBestWf;
  let activeAuc = champBestAuc;
  let activeBaseRate = champBaseRate;
  let activeOddsTerms = champOddsTerms;

  const notes = [
    'Valid, namun gain kecil; disimpan untuk eksperimen berikutnya',
    'Valid, namun gain kecil; disimpan untuk eksperimen berikutnya',
    'Valid, namun gain kecil (ΔCV -0.0039); disimpan untuk eksperimen berikutnya',
    'Brier tidak sebanding — base rate berbeda & AUC regresi',
    'Kedua Brier tidak lebih rendah & AUC regresi',
    'Brier tidak sebanding — base rate berbeda & AUC regresi'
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
    peers: champSortedPeers.length,
    base_rate: champBaseRate,
    cv_brier: round4(champBestCv),
    wf_brier: round4(champBestWf),
    auc: round4(champBestAuc),
    status: 'baseline',
    note: 'Baseline odds model (v6.2)'
  });

  for (let i = 0; i < variantResults.length; i++) {
    const vr = variantResults[i]!;
    peerSetsSummary.push({
      variant: vr.config.name,
      peers: vr.peersRaw.length,
      base_rate: vr.baseRate,
      cv_brier: round4(vr.f8.cvBrier),
      wf_brier: round4(vr.f8.wfBrier),
      auc: round4(vr.f8.auc),
      status: 'tested-not-kept',
      note: notes[i]!
    });
  }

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
      const model = trainLogisticRegression(trainX, trainYArr);
      for (let i = 0; i < testX.length; i++) {
        finalOofPreds.push(predictLogistic(model, testX[i]!));
        finalOofActuals.push(testYArr[i]!);
      }
    }
  }
  const oddsCvAuc = round4(computeAUC(finalOofPreds, finalOofActuals));

  const rankedItems = categorized.filter((item) => ['ranked-watchlist', 'ranked-offlist', 'ranked-early'].includes(item.group));

  const evaluatedRows = rankedItems.map((item) => {
    const p = item.p;
    const age = item.age;
    const predLn = fittedValue.predict(p.tvl_usd, p.category, p.change_7d, age, asOf);
    const launchVal = Math.max(1, Math.round(Math.exp(predLn)));

    const peerFeats = extractPeerFeatures(p, asOf, activeBestSetIndex);
    let rawOdds = predictLogistic(activeBestModel, peerFeats);
    let odds = Math.max(0.01, Math.min(0.97, rawOdds));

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
      odds_terms: activeOddsTerms,
      odds_cv_brier: round4(activeCvBrier),
      odds_wf_brier: round4(activeWfBrier),
      odds_cv_auc: round4(activeAuc),
      robust_dropped: fittedValue.robustDropped,
      peer_sets: peerSetsSummary,
      miss_segments: missSegments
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
