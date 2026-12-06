/**
 * NovaCorridor FX Quote, Live Textile Tickers, Legacy SWIFT Comparison,
 * Altana Session-Key Policy Guard & Multi-Corridor Batch Payroll Engine.
 */

import {
  ALTANA_CELO_CONFIG,
  CELO_PROTOCOLS,
  DEFAULT_PAYOUT_WALLET,
  encodeErc20TransferCalldata,
  resolveToken,
} from "./celo-rpc.mjs";
import { appendDataSuffix, sha256Hex } from "./erc8021.mjs";
import {
  TEXTILE_CORRIDOR_META,
  buildRipioRampUrl,
  buildTextileRfqRequest,
  getCorridorFallbackRail,
  resolveTextileTickerId,
} from "./textile-fx.mjs";

export const DEFAULT_ATTRIBUTION_CODE = "celo_649f522e1955";

/** Reference USD rates used only if live open.er-api.com is unreachable (flagged in output). */
export const FALLBACK_USD_RATES = {
  USD: 1.0,
  EUR: 0.945,
  NGN: 1452.0,
  IDR: 18485.0,
  BRL: 5.7,
  ARS: 1743.5,
  MXN: 19.79,
  COP: 3545.45,
  KES: 129.2,
  PHP: 58.9,
};

/** Typical corridor spread in basis points (100 bps = 1%) used when Textile live bid is absent. */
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

/** Legacy SWIFT/correspondent wire benchmark: ~3.8% FX markup + $25 wire fee per cross-border transfer. */
export const LEGACY_SWIFT_BENCHMARK = {
  fxMarkupBps: 380,
  flatWireFeeUsd: 25,
};

/**
 * Interactive demonstration payroll scenario (sample distributed studio contractors)
 * illustrating end-to-end Textile FX routing + Altana session-key cap enforcement.
 */
export const DEFAULT_PAYROLL_SCENARIO = {
  scenarioName: "Distributed Product Studio — Weekly Local-Currency Contractor Payouts (Simulation)",
  treasuryAsset: "USD₮",
  defaultSessionCapUsd: 1000,
  defaultPeriod: "week",
  defaultFeeCurrency: "USD₮",
  items: [
    {
      id: "inv-2026-1201",
      contractor: "Adaeze O. (Lagos, NG)",
      role: "Frontend Engineer",
      sellSymbol: "USD₮",
      buySymbol: "cNGN",
      sellAmountHuman: 320,
      recipient: DEFAULT_PAYOUT_WALLET,
    },
    {
      id: "inv-2026-1202",
      contractor: "Mateo R. (Buenos Aires, AR)",
      role: "Smart Contract QA",
      sellSymbol: "USD₮",
      buySymbol: "wARS",
      sellAmountHuman: 280,
      recipient: DEFAULT_PAYOUT_WALLET,
    },
    {
      id: "inv-2026-1203",
      contractor: "Camila S. (São Paulo, BR)",
      role: "Product Designer",
      sellSymbol: "USD₮",
      buySymbol: "wBRL",
      sellAmountHuman: 240,
      recipient: DEFAULT_PAYOUT_WALLET,
    },
    {
      id: "inv-2026-1204",
      contractor: "Budi K. (Jakarta, ID)",
      role: "Backend Indexing",
      sellSymbol: "USD₮",
      buySymbol: "IDRX",
      sellAmountHuman: 210,
      recipient: DEFAULT_PAYOUT_WALLET,
    },
  ],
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
 * Generates an @altananetwork/sdk-compatible Celo Mainnet session policy manifest
 * matching grantSession({ permissions: { calls, spend }, expiry }) + ERC-8021 appCode.
 */
export function buildAltanaSessionSpec({
  spendCapUsd = 1000,
  period = "week",
  sellSymbol = "USD₮",
  feeCurrency = "USD₮",
  expiryDays = 7,
  attributionCode = DEFAULT_ATTRIBUTION_CODE,
  allowlist = [
    CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR,
    CELO_PROTOCOLS.MENTO_BROKER_PROXY,
    "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
    "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
  ],
  nowMs = Date.now(),
} = {}) {
  const sellToken = resolveToken(sellSymbol) ?? resolveToken("USD₮");
  const feeToken = ALTANA_CELO_CONFIG.feeCurrencies.includes(feeCurrency) ? feeCurrency : "USD₮";
  const capNum = Math.max(0, Number(spendCapUsd) || 0);
  const limitAtomic = toAtomic(capNum.toFixed(Math.min(sellToken.decimals, 6)), sellToken.decimals);
  const expiryUnix = Math.floor(nowMs / 1000) + Math.max(1, Number(expiryDays) || 7) * 86400;

  return {
    sdk: "@altananetwork/sdk",
    chain: "CELO",
    chainId: ALTANA_CELO_CONFIG.chainId,
    relayUrl: ALTANA_CELO_CONFIG.relayUrl,
    keyStore: ALTANA_CELO_CONFIG.keyStore,
    keyStoreController: ALTANA_CELO_CONFIG.keyStoreController,
    feeCurrency: feeToken,
    appCode: [attributionCode, "novacorridor"],
    wireAttributionOrder: ["altana", attributionCode, "novacorridor"],
    grantSessionParams: {
      chainId: ALTANA_CELO_CONFIG.chainId,
      permissions: {
        calls: allowlist.map((to) => ({ to })),
        spend: [
          {
            token: sellToken.address,
            symbol: sellToken.symbol,
            limitAtomic: limitAtomic.toString(),
            limitHuman: capNum,
            period,
          },
        ],
      },
      expiry: expiryUnix,
      expiryIso: new Date(expiryUnix * 1000).toISOString(),
    },
  };
}

/**
 * Evaluates an Altana Smart Agentic Wallet session-key policy before execution.
 * Mirrors Altana KeyStore constraints: spend cap per period, contract allowlist, expiry, and revocation.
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
  const revoked = Boolean(sessionPolicy.revoked);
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
  const sessionActive = validInputs && !revoked;
  const reasons = [];
  if (!validInputs) reasons.push("INVALID_POLICY_INPUT");
  if (validInputs && revoked) reasons.push("SESSION_REVOKED");
  if (validInputs && !withinSpendCap) reasons.push("SPEND_CAP_EXCEEDED");
  if (validInputs && !contractAllowed) reasons.push("CONTRACT_NOT_ALLOWLISTED");
  if (validInputs && !sessionNotExpired) reasons.push("SESSION_EXPIRED");

  const checks = {
    withinSpendCap,
    remainingCapUsd: validInputs ? Number(Math.max(0, capUsd - spentPeriodUsd).toFixed(4)) : 0,
    contractAllowed,
    sessionNotExpired,
    sessionActive,
    expiresAtIso: Number.isFinite(expiresAtMs) ? new Date(expiresAtMs).toISOString() : null,
    reasons,
  };
  return {
    approved: validInputs && sessionActive && withinSpendCap && contractAllowed && sessionNotExpired,
    ...checks,
  };
}

/**
 * Evaluates a sequential batch of payouts under a single Altana session-key policy,
 * tracking cumulative period spend so later payouts cannot exceed the period cap.
 */
export function evaluateAltanaBatchPolicy(payments, sessionPolicy = {}, nowMs = Date.now()) {
  const initialSpent = Number(sessionPolicy.spentInPeriodUsd ?? 0);
  const capUsd = Number(sessionPolicy.spendCapUsd ?? 500);
  const validHeader = Number.isFinite(initialSpent) && initialSpent >= 0 && Number.isFinite(capUsd) && capUsd >= 0;
  let cumulativeSpentUsd = validHeader ? initialSpent : 0;
  const decisions = [];
  for (const item of payments) {
    const decision = evaluateAltanaSessionPolicy({
      usdAmount: item.usdAmount,
      targetContract: item.targetContract,
      sessionPolicy: validHeader
        ? { ...sessionPolicy, spentInPeriodUsd: cumulativeSpentUsd }
        : { ...sessionPolicy, spendCapUsd: -1 },
      nowMs,
    });
    if (decision.approved) {
      cumulativeSpentUsd = Number((cumulativeSpentUsd + Number(item.usdAmount)).toFixed(6));
    }
    decisions.push({ ...item, decision, cumulativeSpentAfterUsd: cumulativeSpentUsd });
  }
  return {
    approvedCount: decisions.filter((d) => d.decision.approved).length,
    blockedCount: decisions.filter((d) => !d.decision.approved).length,
    totalApprovedUsd: validHeader ? Number((cumulativeSpentUsd - initialSpent).toFixed(4)) : 0,
    remainingCapUsd: validHeader ? Number(Math.max(0, capUsd - cumulativeSpentUsd).toFixed(4)) : 0,
    decisions,
  };
}

/**
 * Computes a full corridor conversion + payout quote with optional live Textile FX bid,
 * legacy SWIFT cost comparison, Ripio off-ramp URL, Textile v2 RFQ payload, and ERC-8021 tagged calldata.
 */
export function computeCorridorQuote({
  sellSymbol = "USD₮",
  buySymbol = "cNGN",
  sellAmountHuman = 100,
  recipient = DEFAULT_PAYOUT_WALLET,
  usdRates = FALLBACK_USD_RATES,
  rateSource = "benchmark",
  textileTickers = null,
  gasPriceWei = "202500000000", // ~202.5 Gwei
  celoUsdPrice = 0.85,
  attributionCode = DEFAULT_ATTRIBUTION_CODE,
  altanaSessionPolicy = {},
  targetContractOverride = null,
  nowMs = Date.now(),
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

  const textileTickerId = resolveTextileTickerId(sellToken.symbol, buyToken.symbol);
  const isTextileCorridor = Boolean(textileTickerId);

  const textileTicker =
    isTextileCorridor && textileTickers
      ? textileTickers[textileTickerId] ??
        (sellToken.symbol === "USD₮" ? textileTickers[buyToken.symbol] : null) ??
        null
      : null;

  const usdNotional = sellNum / sellUsdRate;
  const midMarketCrossRate = buyUsdRate / sellUsdRate;

  let executionRate;
  let spreadBps;
  let pricingMode = "mid-minus-corridor-spread";
  let effectiveRateSource = rateSource;
  let liquidityStatus = isTextileCorridor ? "BENCHMARK_FALLBACK" : "MENTO_AMM";

  if (textileTicker && Number(textileTicker.bid) > 0) {
    executionRate = Number(textileTicker.bid);
    const diffBps = Math.round(((midMarketCrossRate - executionRate) / midMarketCrossRate) * 10000);
    spreadBps = Number.isFinite(diffBps) ? diffBps : 0;
    pricingMode = "textile-live-bid";
    effectiveRateSource = `Textile FX ${textileTicker.tickerId} live bid (net of fees)`;
    liquidityStatus = "FILLABLE_NOW";
  } else {
    spreadBps = CORRIDOR_SPREAD_BPS[buyToken.currency] ?? 25;
    executionRate = midMarketCrossRate * (1 - spreadBps / 10000);
    if (textileTicker) {
      liquidityStatus = textileTicker.liquidityStatus ?? "INDICATIVE_ONLY";
    }
  }

  const grossBuyHuman = sellNum * executionRate;
  const buyAtomic = toAtomic(grossBuyHuman.toFixed(Math.min(buyToken.decimals, 8)), buyToken.decimals);
  const sellAtomic = toAtomic(sellNum.toFixed(Math.min(sellToken.decimals, 8)), sellToken.decimals);

  // Estimate swap + payout gas on Celo (~185,000 gas units)
  const estimatedGasUnits = 185000n;
  const gasCostWei = estimatedGasUnits * BigInt(gasPriceWei);
  const gasCostCelo = Number(gasCostWei) / 1e18;
  const gasCostUsd = gasCostCelo * celoUsdPrice;

  const executionVenue = isTextileCorridor ? "Textile FX RFQ" : "Mento Broker";
  const settlementContract =
    targetContractOverride ||
    (isTextileCorridor ? CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR : CELO_PROTOCOLS.MENTO_BROKER_PROXY);
  const fallbackRail = isTextileCorridor ? getCorridorFallbackRail(buyToken.symbol, liquidityStatus) : null;

  const rawTransferCalldata = encodeErc20TransferCalldata(recipient, buyAtomic);
  const taggedCalldata = appendDataSuffix(rawTransferCalldata, attributionCode);

  const altanaPolicy = evaluateAltanaSessionPolicy({
    usdAmount: usdNotional,
    targetContract: settlementContract,
    sessionPolicy: altanaSessionPolicy,
    nowMs,
  });

  const spreadUsd = (usdNotional * Math.max(0, spreadBps)) / 10000;
  const onchainAllInCostUsd = spreadUsd + gasCostUsd;
  const swiftFxCostUsd = (usdNotional * LEGACY_SWIFT_BENCHMARK.fxMarkupBps) / 10000;
  const swiftTotalCostUsd = swiftFxCostUsd + LEGACY_SWIFT_BENCHMARK.flatWireFeeUsd;
  const estimatedSavingsVsSwiftUsd = Math.max(0, swiftTotalCostUsd - onchainAllInCostUsd);

  const buyHumanFormatted = Number(formatAtomic(buyAtomic, buyToken.decimals, 6));
  const ripioRampUrl = buildRipioRampUrl({
    buySymbol: buyToken.symbol,
    humanAmount: buyHumanFormatted,
    recipient,
  });
  const textileRfqRequest = isTextileCorridor
    ? buildTextileRfqRequest({
        sellSymbol: sellToken.symbol,
        buySymbol: buyToken.symbol,
        sellAmountAtomic: sellAtomic.toString(),
        taker: recipient,
        attributionCode,
      })
    : null;

  return {
    corridor: `${sellToken.symbol}->${buyToken.symbol}`,
    executionVenue,
    settlementContract,
    rateSource: effectiveRateSource,
    pricingMode,
    liquidityStatus,
    fallbackRail,
    textileTicker: textileTicker
      ? {
          tickerId: textileTicker.tickerId,
          bid: textileTicker.bid,
          ask: textileTicker.ask,
          lastPrice: textileTicker.lastPrice,
          baseVolume24h: textileTicker.baseVolume24h,
        }
      : null,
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
      amountHuman: buyHumanFormatted,
      amountAtomic: buyAtomic.toString(),
    },
    fx: {
      usdNotional: Number(usdNotional.toFixed(4)),
      midMarketCrossRate: Number(midMarketCrossRate.toFixed(6)),
      executionRate: Number(executionRate.toFixed(6)),
      spreadBps,
      spreadUsd: Number(spreadUsd.toFixed(4)),
    },
    gas: {
      estimatedGasUnits: estimatedGasUnits.toString(),
      gasPriceWei: String(gasPriceWei),
      gasCostCelo: Number(gasCostCelo.toFixed(6)),
      gasCostUsd: Number(gasCostUsd.toFixed(6)),
    },
    legacyBankComparison: {
      swiftTotalCostUsd: Number(swiftTotalCostUsd.toFixed(2)),
      onchainAllInCostUsd: Number(onchainAllInCostUsd.toFixed(4)),
      estimatedSavingsUsd: Number(estimatedSavingsVsSwiftUsd.toFixed(2)),
    },
    payout: {
      recipient,
      attributionCode,
      rawCalldata: rawTransferCalldata,
      erc8021TaggedCalldata: taggedCalldata,
      ripioRampUrl,
    },
    textileRfqRequest,
    altanaPolicy,
  };
}

/**
 * Plans and evaluates a full multi-corridor contractor payroll batch under a single
 * Altana session-key policy with cumulative period spend tracking and audit trail.
 */
export function planPayrollBatch({
  items = DEFAULT_PAYROLL_SCENARIO.items,
  usdRates = FALLBACK_USD_RATES,
  rateSource = "benchmark",
  textileTickers = null,
  gasPriceWei = "202500000000",
  attributionCode = DEFAULT_ATTRIBUTION_CODE,
  altanaSessionPolicy = { spendCapUsd: 1000, spentInPeriodUsd: 0 },
  feeCurrency = "USD₮",
  nowMs = Date.now(),
} = {}) {
  let cumulativeSpentUsd = Number(altanaSessionPolicy.spentInPeriodUsd ?? 0);
  const capUsd = Number(altanaSessionPolicy.spendCapUsd ?? 1000);
  const plannedItems = [];
  let totalRequestedUsd = 0;
  let totalApprovedUsd = 0;
  let totalSwiftSavingsUsd = 0;
  let totalGasUsd = 0;

  for (const item of items) {
    const quote = computeCorridorQuote({
      sellSymbol: item.sellSymbol ?? "USD₮",
      buySymbol: item.buySymbol,
      sellAmountHuman: item.sellAmountHuman,
      recipient: item.recipient ?? DEFAULT_PAYOUT_WALLET,
      usdRates,
      rateSource,
      textileTickers,
      gasPriceWei,
      attributionCode,
      altanaSessionPolicy: {
        ...altanaSessionPolicy,
        spentInPeriodUsd: cumulativeSpentUsd,
      },
      targetContractOverride: item.targetContractOverride ?? null,
      nowMs,
    });
    totalRequestedUsd += quote.fx.usdNotional;
    if (quote.altanaPolicy.approved) {
      cumulativeSpentUsd = Number((cumulativeSpentUsd + quote.fx.usdNotional).toFixed(6));
      totalApprovedUsd += quote.fx.usdNotional;
      totalSwiftSavingsUsd += quote.legacyBankComparison.estimatedSavingsUsd;
      totalGasUsd += quote.gas.gasCostUsd;
    }
    plannedItems.push({
      id: item.id,
      contractor: item.contractor,
      role: item.role ?? "",
      quote,
      cumulativeSpentAfterUsd: Number(cumulativeSpentUsd.toFixed(4)),
    });
  }

  const approvedCount = plannedItems.filter((p) => p.quote.altanaPolicy.approved).length;
  const blockedCount = plannedItems.length - approvedCount;

  const basePlan = {
    schemaVersion: "novacorridor.payroll-audit.v1",
    generatedAt: new Date(nowMs).toISOString(),
    attributionCode,
    altanaSessionSpec: buildAltanaSessionSpec({
      spendCapUsd: capUsd,
      period: altanaSessionPolicy.period ?? "week",
      feeCurrency,
      attributionCode,
      nowMs,
    }),
    summary: {
      totalItems: plannedItems.length,
      approvedCount,
      blockedCount,
      revoked: Boolean(altanaSessionPolicy.revoked),
      expired: Boolean(
        altanaSessionPolicy.expiresAtIso &&
          Number.isFinite(Date.parse(altanaSessionPolicy.expiresAtIso)) &&
          nowMs >= Date.parse(altanaSessionPolicy.expiresAtIso),
      ),
      sessionCapUsd: Number.isFinite(capUsd) ? Math.max(0, capUsd) : 0,
      totalRequestedUsd: Number(totalRequestedUsd.toFixed(2)),
      totalApprovedUsd: Number(totalApprovedUsd.toFixed(2)),
      remainingCapUsd: Number.isFinite(capUsd) ? Number(Math.max(0, capUsd - cumulativeSpentUsd).toFixed(2)) : 0,
      utilizationPct:
        Number.isFinite(capUsd) && capUsd > 0 ? Number(Math.min(100, (cumulativeSpentUsd / capUsd) * 100).toFixed(1)) : 0,
      totalGasUsd: Number(totalGasUsd.toFixed(6)),
      totalSavingsVsSwiftUsd: Number(totalSwiftSavingsUsd.toFixed(2)),
    },
    items: plannedItems,
  };

  return {
    auditDigest: `sha256:${computePayrollAuditDigest(basePlan)}`,
    ...basePlan,
  };
}

/** Computes a deterministic SHA-256 hex digest over the canonical payroll audit receipt. */
export function computePayrollAuditDigest(plan) {
  const canonical = {
    schemaVersion: plan.schemaVersion ?? "novacorridor.payroll-audit.v1",
    generatedAt: plan.generatedAt,
    attributionCode: plan.attributionCode,
    summary: plan.summary,
    items: (plan.items ?? []).map((it) => ({
      id: it.id,
      contractor: it.contractor,
      corridor: it.quote?.corridor,
      settlementContract: it.quote?.settlementContract,
      sellAmountAtomic: it.quote?.sellToken?.amountAtomic,
      buyAmountAtomic: it.quote?.buyToken?.amountAtomic,
      approved: it.quote?.altanaPolicy?.approved,
      reasons: it.quote?.altanaPolicy?.reasons,
      erc8021TaggedCalldata: it.quote?.payout?.erc8021TaggedCalldata,
    })),
  };
  return sha256Hex(JSON.stringify(canonical));
}

/** Deterministically verifies a downloaded payroll audit receipt against its SHA-256 digest. */
export function verifyPayrollAuditReceipt(receipt) {
  if (!receipt || typeof receipt !== "object" || typeof receipt.auditDigest !== "string") {
    return { valid: false, expectedDigest: null, actualDigest: null, reason: "MISSING_AUDIT_DIGEST" };
  }
  const actualDigest = `sha256:${computePayrollAuditDigest(receipt)}`;
  const valid = receipt.auditDigest === actualDigest;
  return {
    valid,
    expectedDigest: receipt.auditDigest,
    actualDigest,
    reason: valid ? "OK" : "DIGEST_MISMATCH",
  };
}
