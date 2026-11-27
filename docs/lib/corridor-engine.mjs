/**
 * NovaCorridor FX Quote, Spread, Gas & Altana Session-Key Policy Engine.
 */

import {
  CELO_PROTOCOLS,
  DEFAULT_PAYOUT_WALLET,
  encodeErc20TransferCalldata,
  resolveToken,
} from "./celo-rpc.mjs";
import { appendDataSuffix } from "./erc8021.mjs";

export const DEFAULT_ATTRIBUTION_CODE = "celo_649f522e1955";

/** Reference USD rates used only if live open.er-api.com is unreachable (flagged in output). */
export const FALLBACK_USD_RATES = {
  USD: 1.0,
  EUR: 0.945,
  NGN: 1650.0,
  IDR: 15950.0,
  BRL: 5.77,
  ARS: 1600.69,
  MXN: 20.45,
  COP: 4380.0,
  KES: 129.2,
  PHP: 58.9,
};

/** Typical corridor spread in basis points (100 bps = 1%). */
export const CORRIDOR_SPREAD_BPS = {
  USD: 4,
  EUR: 12,
  BRL: 18,
  MXN: 16,
  COP: 25,
  ARS: 35,
  NGN: 28,
  IDR: 22,
  KES: 20,
  PHP: 22,
};

export async function fetchLiveUsdRates({ timeoutMs = 8000, fetchImpl = fetch } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl("https://open.er-api.com/v6/latest/USD", { signal: ctrl.signal });
    if (!res.ok) throw new Error(`FX API HTTP ${res.status}`);
    const data = await res.json();
    if (data?.result !== "success" || !data?.rates) throw new Error("Unexpected FX payload");
    return {
      source: "open.er-api.com (live)",
      isLive: true,
      updatedAtUtc: data.time_last_update_utc ?? new Date().toISOString(),
      rates: data.rates,
    };
  } catch (err) {
    return {
      source: `fallback-benchmark (${err.message})`,
      isLive: false,
      updatedAtUtc: new Date().toISOString(),
      rates: { ...FALLBACK_USD_RATES },
    };
  } finally {
    clearTimeout(timer);
  }
}

export function toAtomic(humanAmount, decimals) {
  const str = String(humanAmount).trim();
  if (!/^\d+(\.\d+)?$/.test(str)) {
    throw new Error(`Invalid numeric amount: ${humanAmount}`);
  }
  const [whole, frac = ""] = str.split(".");
  const paddedFrac = (frac + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(paddedFrac || "0");
}

export function formatAtomic(atomic, decimals, maxFractionDigits = 6) {
  const val = BigInt(atomic);
  const base = 10n ** BigInt(decimals);
  const whole = val / base;
  const rem = val % base;
  if (decimals === 0 || rem === 0n) return whole.toString();
  const fracStr = rem.toString().padStart(decimals, "0").slice(0, maxFractionDigits).replace(/0+$/, "");
  return fracStr ? `${whole}.${fracStr}` : whole.toString();
}

/**
 * Evaluates an Altana Smart Agentic Wallet session-key policy before execution.
 * Mirrors Altana KeyStore constraints: spend cap per period, contract allowlist, and expiry.
 */
export function evaluateAltanaSessionPolicy({
  usdAmount,
  targetContract,
  sessionPolicy = {},
  nowMs = Date.now(),
}) {
  const amountNum = Number(usdAmount);
  const capUsd = Number(sessionPolicy.spendCapUsd ?? 500);
  const spentPeriodUsd = Number(sessionPolicy.spentInPeriodUsd ?? 0);
  const expiresAtMs = sessionPolicy.expiresAtIso
    ? Date.parse(sessionPolicy.expiresAtIso)
    : nowMs + 7 * 24 * 3600 * 1000;
  const validInputs =
    Number.isFinite(amountNum) &&
    amountNum > 0 &&
    Number.isFinite(capUsd) &&
    capUsd >= 0 &&
    Number.isFinite(spentPeriodUsd) &&
    spentPeriodUsd >= 0 &&
    Number.isFinite(expiresAtMs);

  const allowlist = (
    sessionPolicy.allowlist ?? [
      CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR,
      CELO_PROTOCOLS.MENTO_BROKER_PROXY,
      "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
      "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
    ]
  ).map((a) => a.toLowerCase());

  const withinSpendCap = validInputs && spentPeriodUsd + amountNum <= capUsd;
  const contractAllowed = validInputs && allowlist.includes(String(targetContract).toLowerCase());
  const sessionNotExpired = validInputs && nowMs < expiresAtMs;
  const reasons = [];
  if (!validInputs) reasons.push("INVALID_POLICY_INPUT");
  if (validInputs && !withinSpendCap) reasons.push("SPEND_CAP_EXCEEDED");
  if (validInputs && !contractAllowed) reasons.push("CONTRACT_NOT_ALLOWLISTED");
  if (validInputs && !sessionNotExpired) reasons.push("SESSION_EXPIRED");

  const checks = {
    withinSpendCap,
    remainingCapUsd: validInputs ? Number(Math.max(0, capUsd - spentPeriodUsd).toFixed(4)) : 0,
    contractAllowed,
    sessionNotExpired,
    expiresAtIso: Number.isFinite(expiresAtMs) ? new Date(expiresAtMs).toISOString() : null,
    reasons,
  };
  return {
    approved: validInputs && withinSpendCap && contractAllowed && sessionNotExpired,
    ...checks,
  };
}

/**
 * Evaluates a sequential batch of payouts under a single Altana session-key policy,
 * tracking cumulative period spend so later payouts cannot exceed the period cap.
 */
export function evaluateAltanaBatchPolicy(payments, sessionPolicy = {}, nowMs = Date.now()) {
  let cumulativeSpentUsd = Number(sessionPolicy.spentInPeriodUsd ?? 0);
  const decisions = [];
  for (const item of payments) {
    const decision = evaluateAltanaSessionPolicy({
      usdAmount: item.usdAmount,
      targetContract: item.targetContract,
      sessionPolicy: { ...sessionPolicy, spentInPeriodUsd: cumulativeSpentUsd },
      nowMs,
    });
    if (decision.approved) {
      cumulativeSpentUsd = Number((cumulativeSpentUsd + Number(item.usdAmount)).toFixed(6));
    }
    decisions.push({ ...item, decision, cumulativeSpentAfterUsd: cumulativeSpentUsd });
  }
  const capUsd = Number(sessionPolicy.spendCapUsd ?? 500);
  return {
    approvedCount: decisions.filter((d) => d.decision.approved).length,
    blockedCount: decisions.filter((d) => !d.decision.approved).length,
    totalApprovedUsd: Number((cumulativeSpentUsd - Number(sessionPolicy.spentInPeriodUsd ?? 0)).toFixed(4)),
    remainingCapUsd: Number(Math.max(0, capUsd - cumulativeSpentUsd).toFixed(4)),
    decisions,
  };
}

/**
 * Computes a full corridor conversion + payout quote with ERC-8021 tagged calldata.
 */
export function computeCorridorQuote({
  sellSymbol = "USD₮",
  buySymbol = "cNGN",
  sellAmountHuman = 100,
  recipient = DEFAULT_PAYOUT_WALLET,
  usdRates = FALLBACK_USD_RATES,
  rateSource = "benchmark",
  gasPriceWei = "202500000000", // ~202.5 Gwei
  celoUsdPrice = 0.85,
  attributionCode = DEFAULT_ATTRIBUTION_CODE,
  altanaSessionPolicy = {},
}) {
  const sellToken = resolveToken(sellSymbol);
  const buyToken = resolveToken(buySymbol);
  if (!sellToken) throw new Error(`Unsupported sell token: ${sellSymbol}`);
  if (!buyToken) throw new Error(`Unsupported buy token: ${buySymbol}`);
  if (sellToken.address.toLowerCase() === buyToken.address.toLowerCase()) {
    throw new Error("sellSymbol and buySymbol must differ");
  }

  const sellNum = Number(sellAmountHuman);
  if (!Number.isFinite(sellNum) || sellNum <= 0) {
    throw new Error(`sellAmountHuman must be > 0 (got ${sellAmountHuman})`);
  }

  const sellUsdRate = Number(usdRates[sellToken.currency] ?? FALLBACK_USD_RATES[sellToken.currency]);
  const buyUsdRate = Number(usdRates[buyToken.currency] ?? FALLBACK_USD_RATES[buyToken.currency]);
  if (!sellUsdRate || !buyUsdRate) {
    throw new Error(`Missing FX rate for ${sellToken.currency} or ${buyToken.currency}`);
  }

  const usdNotional = sellNum / sellUsdRate;
  const midMarketCrossRate = buyUsdRate / sellUsdRate; // buy per 1 sell
  const spreadBps = CORRIDOR_SPREAD_BPS[buyToken.currency] ?? 25;
  const executionRate = midMarketCrossRate * (1 - spreadBps / 10000);

  const grossBuyHuman = sellNum * executionRate;
  const buyAtomic = toAtomic(grossBuyHuman.toFixed(Math.min(buyToken.decimals, 8)), buyToken.decimals);
  const sellAtomic = toAtomic(sellNum.toFixed(Math.min(sellToken.decimals, 8)), sellToken.decimals);

  // Estimate swap + payout gas on Celo (~185,000 gas units)
  const estimatedGasUnits = 185000n;
  const gasCostWei = estimatedGasUnits * BigInt(gasPriceWei);
  const gasCostCelo = Number(gasCostWei) / 1e18;
  const gasCostUsd = gasCostCelo * celoUsdPrice;

  const isTextileCorridor =
    sellToken.symbol === "USD₮" &&
    ["cNGN", "IDRX", "wBRL", "wARS", "wMXN", "wCOP"].includes(buyToken.symbol);
  const executionVenue = isTextileCorridor ? "Textile FX RFQ" : "Mento Broker";
  const settlementContract = isTextileCorridor
    ? CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR
    : CELO_PROTOCOLS.MENTO_BROKER_PROXY;

  const rawTransferCalldata = encodeErc20TransferCalldata(recipient, buyAtomic);
  const taggedCalldata = appendDataSuffix(rawTransferCalldata, attributionCode);

  const altanaPolicy = evaluateAltanaSessionPolicy({
    usdAmount: usdNotional,
    targetContract: settlementContract,
    sessionPolicy: altanaSessionPolicy,
  });

  return {
    corridor: `${sellToken.symbol}->${buyToken.symbol}`,
    executionVenue,
    settlementContract,
    rateSource,
    sellToken: {
      symbol: sellToken.symbol,
      address: sellToken.address,
      decimals: sellToken.decimals,
      amountHuman: sellNum,
      amountAtomic: sellAtomic.toString(),
    },
    buyToken: {
      symbol: buyToken.symbol,
      address: buyToken.address,
      decimals: buyToken.decimals,
      amountHuman: Number(formatAtomic(buyAtomic, buyToken.decimals, 6)),
      amountAtomic: buyAtomic.toString(),
    },
    fx: {
      usdNotional: Number(usdNotional.toFixed(4)),
      midMarketCrossRate: Number(midMarketCrossRate.toFixed(6)),
      executionRate: Number(executionRate.toFixed(6)),
      spreadBps,
      spreadUsd: Number(((usdNotional * spreadBps) / 10000).toFixed(4)),
    },
    gas: {
      estimatedGasUnits: estimatedGasUnits.toString(),
      gasPriceWei: String(gasPriceWei),
      gasCostCelo: Number(gasCostCelo.toFixed(6)),
      gasCostUsd: Number(gasCostUsd.toFixed(6)),
    },
    payout: {
      recipient,
      attributionCode,
      rawCalldata: rawTransferCalldata,
      erc8021TaggedCalldata: taggedCalldata,
    },
    altanaPolicy,
  };
}
