/**
 * Token Radar Model (radar-2)
 * Category-calibrated multiples from the snapshot's live-token protocols, a chain-diversity bonus,
 * and the full rankable board with no cap.
 */

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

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

export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  reach_per_chain: number;
  reach_max_chains: number;
  multiple_min: number;
  multiple_max: number;
  min_category_samples: number;
  category_multiples: Record<string, number>;
  overall_multiple: number;
}

export interface ModelBreakdown {
  base_multiple: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  reach_multiplier: number;
  category_multiple: number;
  age_days: number | null;
}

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
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: ModelBreakdown;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  reach_multiplier: number;
  category_multiple: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

export interface BoardSummary {
  board: BoardRow[];
  radar: RadarData;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  reach_per_chain: 0.02,
  reach_max_chains: 5,
  multiple_min: 0.02,
  multiple_max: 1.0,
  min_category_samples: 5,
  category_multiples: {},
  overall_multiple: 0.25,
};

export const MODEL_VERSION = 'radar-2';
export const LIVE_ROWS = 24;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function round4(val: number): number {
  return Number(val.toFixed(4));
}

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category === 'CEX') return false;
  const verRegex = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  if (verRegex.test(p.name)) return false;
  return true;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (!listedAt) return null;
  const asOfDate = new Date(asOf);
  const listedDate = new Date(listedAt);
  if (isNaN(asOfDate.getTime()) || isNaN(listedDate.getTime())) return null;
  const diffMs = asOfDate.getTime() - listedDate.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(0, days);
}

export function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

export function categoryMultiples(snapshot: Snapshot): { byCategory: Map<string, number>; overall: number } {
  const liveProtocols = snapshot.protocols.filter(p => !isPreToken(p) && (p.category !== 'CEX'));
  const validLive = liveProtocols.filter(p => typeof p.mcap_usd === 'number' && p.mcap_usd > 0 && typeof p.tvl_usd === 'number' && p.tvl_usd > 0);

  const ratios = validLive.map(p => (p.mcap_usd as number) / p.tvl_usd);
  const overallMedian = ratios.length > 0 ? median(ratios) : 0.25;

  const byCatMap = new Map<string, SnapshotProtocol[]>();
  for (const p of validLive) {
    const cat = p.category ?? 'Unassigned';
    if (!byCatMap.has(cat)) {
      byCatMap.set(cat, []);
    }
    byCatMap.get(cat)!.push(p);
  }

  const byCategory = new Map<string, number>();
  for (const [cat, protos] of byCatMap.entries()) {
    const catRatios = protos.map(p => (p.mcap_usd as number) / p.tvl_usd);
    if (catRatios.length >= 5) {
      const med = median(catRatios);
      const clamped = clamp(med, 0.02, 1.0);
      byCategory.set(cat, clamped);
    } else {
      const clamped = clamp(overallMedian, 0.02, 1.0);
      byCategory.set(cat, clamped);
    }
  }

  const clampedOverall = clamp(overallMedian, 0.02, 1.0);
  return { byCategory, overall: clampedOverall };
}

export function multipleFor(protocol: SnapshotProtocol, model: ModelConstants | { byCategory: Map<string, number> | Record<string, number>; overall: number }): number {
  const cat = protocol.category;
  let byCat: Map<string, number> | Record<string, number> | undefined;
  let overall = 0.25;

  if ('category_multiples' in model && 'overall_multiple' in model) {
    byCat = model.category_multiples;
    overall = model.overall_multiple;
  } else if ('byCategory' in model && 'overall' in model) {
    byCat = model.byCategory;
    overall = model.overall;
  }

  let rawMult = overall;
  if (cat && byCat) {
    if (byCat instanceof Map) {
      if (byCat.has(cat)) {
        rawMult = byCat.get(cat)!;
      }
    } else if (typeof byCat === 'object' && byCat !== null) {
      if (cat in byCat) {
        rawMult = byCat[cat];
      }
    }
  }

  const minM = model.multiple_min ?? 0.02;
  const maxM = model.multiple_max ?? 1.0;
  return clamp(rawMult, minM, maxM);
}

export function impliedValue(p: SnapshotProtocol, asOf: string, model: ModelConstants) {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = p.change_7d ?? 0;
  const growthPct = clamp(Number.isFinite(rawGrowth) ? rawGrowth : 0, model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;

  const ageForModel = age ?? model.unknown_age_days;
  const maturityClamped = Math.min(Math.max(ageForModel, 0), model.maturity_days);
  const maturityMult = model.maturity_floor + (maturityClamped / model.maturity_days) * model.maturity_range;

  const chainCount = Array.isArray(p.chains) ? p.chains.length : 0;
  const reachMult = 1 + model.reach_per_chain * Math.min(chainCount, model.reach_max_chains);

  const multiple = multipleFor(p, model);
  const base = p.tvl_usd * multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * reachMult));

  return {
    implied,
    growthPct,
    growthMult,
    maturityMult,
    reachMult,
    age,
    multiple,
  };
}

export function capitalFor(p: SnapshotProtocol): number {
  const tvl = p.tvl_usd;
  if (tvl >= 5000000000) return 250;
  if (tvl >= 1000000000) return 150;
  if (tvl >= 100000000) return 100;
  return 50;
}

export function chainOf(p: SnapshotProtocol): string {
  if (Array.isArray(p.chains) && p.chains.length > 0 && typeof p.chains[0] === 'string') {
    return p.chains[0];
  }
  return 'its main chain';
}

export function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const cat = (p.category ?? '').toLowerCase();
  const name = p.name;

  if (cat.includes('lend') || cat.includes('cdp') || cat.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  }
  if (cat.includes('dex') || cat.includes('yield') || cat.includes('leveraged farm')) {
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  }
  if (cat.includes('bridge')) {
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  }
  if (cat.includes('staking') || cat.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  }
  if (cat.includes('perpetual') || cat.includes('derivative')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  }
  if (cat.includes('prediction')) {
    return `Fund $${capital} and place one market position on ${name}.`;
  }
  if (cat.includes('curator') || cat.includes('allocator')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  }
  if (cat.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  }
  if (cat.includes('rwa')) {
    return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  }
  if (cat.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const capital = capitalFor(p);
  const chain = chainOf(p);
  const actionText = actionFor(p, capital, chain);
  const gasStep2 = capital >= 150 ? 8 : 4;
  const holdDays = age === null || age < 180 ? 60 : age < 365 ? 45 : 30;

  return [
    {
      text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionText,
      cost: `$${capital} of capital and about $${gasStep2} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.',
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${holdDays} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${holdDays} days`,
    },
    {
      text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.",
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.',
      cost: 'nothing but the log',
      time: '5 minutes',
    },
    {
      text: "Watch the protocol's own X account and blog for a token launch announcement, and be ready to claim in the first window it names.",
      cost: 'nothing to watch',
      time: '5 minutes a week',
    },
  ];
}

export function stepText(step: FarmStep): string {
  const raw = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  let processed = raw;
  if (processed.length > 600) {
    processed = processed.slice(0, 597) + '...';
  } else if (processed.length < 20) {
    processed = processed.padEnd(20, ' ');
  }
  return processed;
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  const live = snapshot.protocols.filter(p => !isPreToken(p) && p.category !== 'CEX');
  live.sort((a, b) => {
    const mcapA = a.mcap_usd ?? 0;
    const mcapB = b.mcap_usd ?? 0;
    if (mcapB !== mcapA) return mcapB - mcapA;
    const tvlA = a.tvl_usd ?? 0;
    const tvlB = b.tvl_usd ?? 0;
    return tvlB - tvlA;
  });
  const top24 = live.slice(0, LIVE_ROWS);
  return top24.map(p => ({
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    mcap_usd: p.mcap_usd,
    change_7d: p.change_7d,
  }));
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    reach_multiplier: row.model.reach_multiplier,
    category_multiple: row.model.category_multiple,
  };
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const cm = categoryMultiples(snapshot);
  const effectiveModel: ModelConstants = {
    ...model,
    category_multiples: Object.fromEntries(cm.byCategory.entries()),
    overall_multiple: cm.overall,
  };

  const protocolMap = new Map<string, SnapshotProtocol>();
  for (const p of snapshot.protocols) {
    protocolMap.set(p.slug, p);
  }

  const chosenSlugs = new Set<string>();
  const chosenProtocols: SnapshotProtocol[] = [];

  for (const slug of snapshot.watchlist) {
    if (!chosenSlugs.has(slug)) {
      const p = protocolMap.get(slug);
      if (p) {
        chosenSlugs.add(slug);
        chosenProtocols.push(p);
      } else {
        const dummy: SnapshotProtocol = {
          slug,
          name: slug,
          category: null,
          chains: [],
          tvl_usd: 0,
          change_7d: null,
          mcap_usd: null,
          listed_at: null,
          gecko_id: null,
          symbol: null,
        };
        chosenSlugs.add(slug);
        chosenProtocols.push(dummy);
      }
    }
  }

  for (const p of snapshot.protocols) {
    if (p.tvl_usd < snapshot.floor_usd && isRankable(p)) {
      if (!chosenSlugs.has(p.slug)) {
        chosenSlugs.add(p.slug);
        chosenProtocols.push(p);
      }
    }
  }

  const scored = chosenProtocols.map(p => {
    const res = impliedValue(p, snapshot.as_of, effectiveModel);
    const steps = farmSteps(p, res.age);
    const formattedSteps = steps.map(stepText);
    const breakdown: ModelBreakdown = {
      base_multiple: round4(res.multiple),
      growth_pct: res.growthPct,
      growth_multiplier: round4(res.growthMult),
      maturity_multiplier: round4(res.maturityMult),
      reach_multiplier: round4(res.reachMult),
      category_multiple: round4(res.multiple),
      age_days: res.age,
    };

    const row: BoardRow = {
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      gecko_id: p.gecko_id,
      symbol: p.symbol,
      token_status: 'pre-token',
      age_days: res.age,
      implied_value_usd: res.implied,
      model: breakdown,
      farm_steps: formattedSteps,
    };
    return row;
  });

  scored.sort((a, b) => {
    if (b.implied_value_usd !== a.implied_value_usd) {
      return b.implied_value_usd - a.implied_value_usd;
    }
    return a.slug.localeCompare(b.slug);
  });

  scored.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  return scored;
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const cm = categoryMultiples(snapshot);
  const modelCopy: ModelConstants = {
    ...model,
    category_multiples: Object.fromEntries(cm.byCategory.entries()),
    overall_multiple: cm.overall,
  };

  const board = buildBoard(snapshot, modelCopy);
  const live = liveRows(snapshot);

  const watchlistSet = new Set(snapshot.watchlist);
  const earlySize = board.filter(row => !watchlistSet.has(row.slug)).length;

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: modelCopy,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: earlySize,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };

  return { board, radar };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const watchlistSet = new Set(snapshot.watchlist);
  const boardSlugs = new Set(board.map(r => r.slug));

  for (const w of snapshot.watchlist) {
    if (!boardSlugs.has(w)) {
      return `Watchlist slug ${w} is missing from the board.`;
    }
  }

  for (let i = 0; i < board.length; i++) {
    if (board[i].rank !== i + 1) {
      return `Invalid rank at index ${i}: expected ${i + 1}, got ${board[i].rank}`;
    }
  }

  for (let i = 0; i < board.length - 1; i++) {
    if (board[i].implied_value_usd < board[i + 1].implied_value_usd) {
      return `Implied value is increasing down the board between index ${i} and ${i + 1}`;
    }
  }

  if (board.length >= 2) {
    const firstVal = board[0].implied_value_usd;
    const allSame = board.every(r => r.implied_value_usd === firstVal);
    if (allSame) {
      return `All rows share the same implied value (${firstVal}).`;
    }
  }

  for (let i = 0; i < board.length; i++) {
    const row = board[i];
    if (!Array.isArray(row.farm_steps) || row.farm_steps.length < 3 || row.farm_steps.length > 12) {
      return `Row ${row.slug} has invalid farm steps count: ${row.farm_steps?.length}`;
    }
    for (const step of row.farm_steps) {
      if (typeof step !== 'string' || step.length < 20 || step.length > 600) {
        return `Row ${row.slug} has step with invalid length (${step?.length ?? 0}): "${step}"`;
      }
    }
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || !Number.isSafeInteger(row.implied_value_usd)) {
      return `Row ${row.slug} has invalid implied value: ${row.implied_value_usd}`;
    }
  }

  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

export function parseSnapshot(text: string): Snapshot {
  let json: any;
  try {
    json = JSON.parse(text);
  } catch (err: any) {
    throw new SnapshotError(`Failed to parse snapshot JSON: ${err?.message}`);
  }

  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new SnapshotError('Snapshot root must be an object.');
  }

  if (typeof json.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(json.as_of)) {
    throw new SnapshotError(`Invalid or missing 'as_of' date: ${json.as_of}`);
  }

  if (typeof json.source !== 'string') {
    throw new SnapshotError(`Invalid or missing 'source': ${json.source}`);
  }

  if (typeof json.floor_usd !== 'number' || !Number.isInteger(json.floor_usd) || json.floor_usd <= 0 || !Number.isSafeInteger(json.floor_usd)) {
    throw new SnapshotError(`Invalid or missing 'floor_usd': ${json.floor_usd}`);
  }

  if (!Array.isArray(json.protocols)) {
    throw new SnapshotError('Protocols must be an array.');
  }

  if (!Array.isArray(json.watchlist) || json.watchlist.some((w: any) => typeof w !== 'string')) {
    throw new SnapshotError('Watchlist must be an array of strings.');
  }

  const protocols: SnapshotProtocol[] = [];
  for (let i = 0; i < json.protocols.length; i++) {
    const p = json.protocols[i];
    if (!p || typeof p !== 'object') {
      throw new SnapshotError(`Protocol at index ${i} is not an object.`);
    }
    if (typeof p.slug !== 'string' || !p.slug) {
      throw new SnapshotError(`Protocol at index ${i} lacks a valid string 'slug'.`);
    }
    if (typeof p.name !== 'string' || !p.name) {
      throw new SnapshotError(`Protocol ${p.slug} lacks a valid string 'name'.`);
    }
    if (typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`Protocol ${p.slug} lacks a finite numeric 'tvl_usd'.`);
    }

    const category = typeof p.category === 'string' ? p.category : null;
    const chains = Array.isArray(p.chains) ? p.chains.filter((c: any): c is string => typeof c === 'string') : [];
    const change_7d = (typeof p.change_7d === 'number' && Number.isFinite(p.change_7d)) ? p.change_7d : null;
    const mcap_usd = (typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd)) ? p.mcap_usd : null;
    const listed_at = (typeof p.listed_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.listed_at)) ? p.listed_at : null;
    const gecko_id = (typeof p.gecko_id === 'string' && p.gecko_id) ? p.gecko_id : null;
    const symbol = (typeof p.symbol === 'string' && p.symbol) ? p.symbol : null;

    protocols.push({
      slug: p.slug,
      name: p.name,
      category,
      chains,
      tvl_usd: p.tvl_usd,
      change_7d,
      mcap_usd,
      listed_at,
      gecko_id,
      symbol,
    });
  }

  return {
    as_of: json.as_of,
    source: json.source,
    floor_usd: json.floor_usd,
    protocols,
    watchlist: json.watchlist,
  };
}
