/**
 * Textile FX Live Public Rates Feed, RFQ v2 Request Builder & Ripio wFIAT Ramp Handoff.
 * Public rates API (no API key, open CORS): https://api.textilecredit.com/tickers
 * Docs: https://fx-docs.textilecredit.com/api/rates.html
 */

import { CELO_CHAIN_ID, CELO_PROTOCOLS, resolveToken } from "./celo-rpc.mjs";

export const TEXTILE_TICKERS_URL = "https://api.textilecredit.com/tickers";
export const TEXTILE_RFQ_V2_URL = "https://api.textilecredit.com/v2/rfq/quote";
export const TEXTILE_SNAPSHOT_CAPTURED_UTC = "2026-12-06T03:13:55Z";

/** Maps Celo corridor buy symbols to Textile public ticker IDs & Ripio ramp country codes. */
export const TEXTILE_CORRIDOR_META = {
  cNGN: { tickerId: "USDT_NGN", usdcTickerId: "USDC_NGN", currency: "NGN", ripioCountry: null, ripioToken: null, mentoBackstop: null },
  IDRX: { tickerId: "USDT_IDR", usdcTickerId: null, currency: "IDR", ripioCountry: null, ripioToken: null, mentoBackstop: null },
  wBRL: { tickerId: "USDT_WBRL", usdcTickerId: null, currency: "BRL", ripioCountry: "BR", ripioToken: "WBRL", mentoBackstop: "BRLm" },
  wARS: { tickerId: "USDT_WARS", usdcTickerId: null, currency: "ARS", ripioCountry: "AR", ripioToken: "WARS", mentoBackstop: null },
  wMXN: { tickerId: "USDT_MXN", usdcTickerId: null, currency: "MXN", ripioCountry: "MX", ripioToken: "WMXN", mentoBackstop: null },
  wCOP: { tickerId: "USDT_COP", usdcTickerId: null, currency: "COP", ripioCountry: "CO", ripioToken: "WCOP", mentoBackstop: null },
};

/**
 * Resolves the live Textile FX ticker ID for a (sellSymbol, buySymbol) pair on Celo.
 * Supports both USD₮ -> {cNGN, IDRX, wBRL, wARS, wMXN, wCOP} and USDC -> cNGN (USDC_NGN).
 */
export function resolveTextileTickerId(sellSymbol, buySymbol) {
  const sell = resolveToken(sellSymbol);
  const buy = resolveToken(buySymbol);
  if (!sell || !buy) return null;
  const meta = TEXTILE_CORRIDOR_META[buy.symbol];
  if (!meta) return null;
  if (sell.symbol === "USD₮") return meta.tickerId;
  if (sell.symbol === "USDC" && meta.usdcTickerId) return meta.usdcTickerId;
  return null;
}

/**
 * Provides deterministic liquidity-fallback guidance when a Textile corridor has
 * zero active RFQ bid (e.g., weekend/off-hours INDICATIVE_ONLY state).
 */
export function getCorridorFallbackRail(buySymbol, liquidityStatus) {
  if (liquidityStatus === "FILLABLE_NOW") return null;
  const buy = resolveToken(buySymbol);
  const meta = buy ? TEXTILE_CORRIDOR_META[buy.symbol] : null;
  if (!meta) return null;
  if (meta.mentoBackstop) {
    const backstopTok = resolveToken(meta.mentoBackstop);
    return {
      recommendedAction: "ROUTE_VIA_MENTO_24_7_AMM",
      fallbackVenue: "Mento Broker",
      fallbackTokenSymbol: meta.mentoBackstop,
      fallbackTokenAddress: backstopTok?.address ?? null,
      settlementContract: CELO_PROTOCOLS.MENTO_BROKER_PROXY,
      reason: `${meta.tickerId} currently has no active Textile bid (${liquidityStatus}); Mento ${meta.mentoBackstop} provides 24/7 on-chain AMM settlement on Celo.`,
    };
  }
  return {
    recommendedAction: "QUEUE_FOR_ACTIVE_RFQ_WINDOW",
    fallbackVenue: "Textile FX RFQ (next active desk window)",
    fallbackTokenSymbol: buy.symbol,
    fallbackTokenAddress: buy.address,
    settlementContract: CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR,
    reason: `${meta.tickerId} is currently ${liquidityStatus} (bid=0); hold payout in treasury or quote again when Textile market makers reopen.`,
  };
}

/** Snapshot fallback tickers captured from live api.textilecredit.com/tickers for offline/CI runs. */
export const FALLBACK_TEXTILE_TICKERS = {
  USDT_NGN: {
    tickerId: "USDT_NGN",
    baseCurrency: "USDT",
    targetCurrency: "NGN",
    lastPrice: 1452.35,
    bid: 1451.97,
    ask: 1451.84,
    high: 1452.35,
    low: 1443.15,
    baseVolume24h: 2859255.48,
    liquidityStatus: "FILLABLE_NOW",
  },
  USDT_WARS: {
    tickerId: "USDT_WARS",
    baseCurrency: "USDT",
    targetCurrency: "WARS",
    lastPrice: 1743.53,
    bid: 1743.18,
    ask: 1744.23,
    high: 1747.28,
    low: 1736.65,
    baseVolume24h: 88183.7,
    liquidityStatus: "FILLABLE_NOW",
  },
  USDT_WBRL: {
    tickerId: "USDT_WBRL",
    baseCurrency: "USDT",
    targetCurrency: "WBRL",
    lastPrice: 5.703,
    bid: 5.7009,
    ask: 5.7089,
    high: 5.708,
    low: 5.6607,
    baseVolume24h: 7260.23,
    liquidityStatus: "FILLABLE_NOW",
  },
  USDT_IDR: {
    tickerId: "USDT_IDR",
    baseCurrency: "USDT",
    targetCurrency: "IDR",
    lastPrice: 18489.41,
    bid: 18482.73,
    ask: 18487.36,
    high: 18489.41,
    low: 18482.73,
    baseVolume24h: 49273.6,
    liquidityStatus: "FILLABLE_NOW",
  },
  USDT_MXN: {
    tickerId: "USDT_MXN",
    baseCurrency: "USDT",
    targetCurrency: "MXN",
    lastPrice: 19.788,
    bid: 0,
    ask: 0,
    high: 19.788,
    low: 19.788,
    baseVolume24h: 0,
    liquidityStatus: "INDICATIVE_ONLY",
  },
  USDT_COP: {
    tickerId: "USDT_COP",
    baseCurrency: "USDT",
    targetCurrency: "COP",
    lastPrice: 3545.45,
    bid: 0,
    ask: 3545.45,
    high: 3545.45,
    low: 3545.45,
    baseVolume24h: 0,
    liquidityStatus: "INDICATIVE_ONLY",
  },
  USDC_NGN: {
    tickerId: "USDC_NGN",
    baseCurrency: "USDC",
    targetCurrency: "NGN",
    lastPrice: 1456.51,
    bid: 1456.56,
    ask: 1457.44,
    high: 1456.65,
    low: 1456.05,
    baseVolume24h: 674.87,
    liquidityStatus: "FILLABLE_NOW",
  },
};

export function normalizeTextileTicker(raw) {
  const bid = Number(raw?.bid ?? 0);
  const ask = Number(raw?.ask ?? 0);
  const lastPrice = Number(raw?.last_price ?? raw?.lastPrice ?? 0);
  const baseVolume24h = Number(raw?.base_volume ?? raw?.baseVolume24h ?? 0);
  return {
    tickerId: String(raw?.ticker_id ?? raw?.tickerId ?? ""),
    baseCurrency: String(raw?.base_currency ?? raw?.baseCurrency ?? ""),
    targetCurrency: String(raw?.target_currency ?? raw?.targetCurrency ?? ""),
    lastPrice: Number.isFinite(lastPrice) ? lastPrice : 0,
    bid: Number.isFinite(bid) ? bid : 0,
    ask: Number.isFinite(ask) ? ask : 0,
    high: Number(raw?.high ?? lastPrice) || lastPrice,
    low: Number(raw?.low ?? lastPrice) || lastPrice,
    baseVolume24h: Number.isFinite(baseVolume24h) ? baseVolume24h : 0,
    liquidityStatus: bid > 0 ? "FILLABLE_NOW" : "INDICATIVE_ONLY",
  };
}

/**
 * Fetches live Textile FX public tickers (no API key required).
 * In browsers, api.textilecredit.com restricts Access-Control-Allow-Origin to
 * https://app.textilecredit.com, so browser sessions cleanly use the verified
 * snapshot without triggering console CORS errors (Node CLI / MCP fetch live).
 */
export async function fetchTextileLiveTickers({
  timeoutMs = 8000,
  fetchImpl = fetch,
  allowBrowserDirect = false,
} = {}) {
  const buildFallback = (source) => {
    const celoCorridors = {};
    for (const [sym, meta] of Object.entries(TEXTILE_CORRIDOR_META)) {
      if (FALLBACK_TEXTILE_TICKERS[meta.tickerId]) {
        celoCorridors[sym] = { ...FALLBACK_TEXTILE_TICKERS[meta.tickerId] };
      }
    }
    return {
      source,
      isLive: false,
      totalTickers: Object.keys(FALLBACK_TEXTILE_TICKERS).length,
      tickersById: { ...FALLBACK_TEXTILE_TICKERS },
      celoCorridors,
      fetchedAt: new Date().toISOString(),
    };
  };

  if (typeof window !== "undefined" && !allowBrowserDirect) {
    return buildFallback("Textile FX verified snapshot (live via CLI: node src/cli.mjs tickers)");
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(TEXTILE_TICKERS_URL, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Textile Tickers HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list)) throw new Error("Unexpected Textile tickers payload");
    const byId = {};
    for (const item of list) {
      const norm = normalizeTextileTicker(item);
      if (norm.tickerId) byId[norm.tickerId] = norm;
    }
    const celoCorridors = {};
    for (const [sym, meta] of Object.entries(TEXTILE_CORRIDOR_META)) {
      if (byId[meta.tickerId]) {
        celoCorridors[sym] = byId[meta.tickerId];
      }
    }
    return {
      source: "api.textilecredit.com/tickers (live)",
      isLive: true,
      totalTickers: list.length,
      tickersById: byId,
      celoCorridors,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    return buildFallback(`textile-snapshot-fallback (${err.message})`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Builds a Textile FX v2 RFQ quote request envelope for Celo Mainnet (chainId 42220).
 * Keeps includeAttribution=false per Loops House guidance so the caller appends
 * its own ERC-8021 builder tag onto transactions.swap.data before submission.
 */
export function buildTextileRfqRequest({
  sellSymbol = "USD₮",
  buySymbol = "cNGN",
  sellAmountAtomic,
  taker,
  attributionCode = "celo_649f522e1955",
  slippageBps = 50,
}) {
  const sell = resolveToken(sellSymbol);
  const buy = resolveToken(buySymbol);
  if (!sell || !buy) throw new Error(`Unsupported corridor pair: ${sellSymbol}/${buySymbol}`);
  return {
    endpoint: TEXTILE_RFQ_V2_URL,
    method: "POST",
    settlementReactor: CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR,
    body: {
      chainId: CELO_CHAIN_ID,
      sellToken: sell.address,
      buyToken: buy.address,
      sellAmount: String(sellAmountAtomic),
      taker,
      slippageBps,
      includeAttribution: false,
    },
    postQuoteHook: {
      action: "appendDataSuffix(quote.transactions.swap.data, attributionCode)",
      attributionCode,
    },
  };
}

/**
 * Builds an official Ripio fiat off-ramp handoff URL for LatAm wFIAT payouts on Celo (42220).
 * Returns null for non-Ripio tokens (cNGN, IDRX, Mento).
 */
export function buildRipioRampUrl({ buySymbol, humanAmount, recipient }) {
  const meta = TEXTILE_CORRIDOR_META[buySymbol];
  if (!meta || !meta.ripioCountry || !meta.ripioToken) return null;
  const rounded = Math.max(1, Math.round(Number(humanAmount) || 0));
  const params = new URLSearchParams({
    country: meta.ripioCountry,
    chain: String(CELO_CHAIN_ID),
    token: meta.ripioToken,
    amount: String(rounded),
    address: recipient,
  });
  return `https://ramp.ripio.com/?${params.toString()}`;
}
