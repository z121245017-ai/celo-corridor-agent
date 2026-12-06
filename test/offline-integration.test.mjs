import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ALTANA_CELO_CONFIG,
  CELO_CHAIN_ID,
  CELO_PROTOCOLS,
  DEFAULT_PAYOUT_WALLET,
  getNetworkSnapshot,
  getTokenOnchainSnapshot,
} from "../docs/lib/celo-rpc.mjs";
import {
  FALLBACK_TEXTILE_TICKERS,
  buildRipioRampUrl,
  buildTextileRfqRequest,
  fetchTextileLiveTickers,
  getCorridorFallbackRail,
  resolveTextileTickerId,
} from "../docs/lib/textile-fx.mjs";
import {
  buildAltanaSessionSpec,
  computeCorridorQuote,
  evaluateAltanaBatchPolicy,
  evaluateAltanaSessionPolicy,
  fetchLiveUsdRates,
  planPayrollBatch,
  verifyPayrollAuditReceipt,
} from "../docs/lib/corridor-engine.mjs";
import {
  fetchCeloX402Capabilities,
  fetchDexScreenerCeloTelemetry,
  probeCloudRunX402PaymentGate,
  runRiskPreflight,
} from "../docs/lib/risk-preflight.mjs";
import { fromDataSuffix } from "../docs/lib/erc8021.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function makeJsonResponse(body, { status = 200, headers = {} } = {}) {
  const hdr = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => hdr.get(String(k).toLowerCase()) ?? null },
    async json() {
      return body;
    },
  };
}

function encodeAbiShortString(str) {
  const hex = Buffer.from(str, "utf8").toString("hex");
  const lenHex = (hex.length / 2).toString(16).padStart(64, "0");
  const padded = hex.padEnd(64, "0");
  return `0x${"0".repeat(62)}20${lenHex}${padded}`;
}

test("OFFLINE MOCK RPC: getNetworkSnapshot parses chainId, gas, ERC-8004, Textile, Mento & Altana KeyStore", async () => {
  const mockFetch = async (_url, init) => {
    const batch = JSON.parse(init.body);
    const results = batch.map((req) => {
      if (req.id === "chainId") return { jsonrpc: "2.0", id: req.id, result: "0xa4ec" };
      if (req.id === "blockNumber") return { jsonrpc: "2.0", id: req.id, result: "0x501c5b0" };
      if (req.id === "gasPrice") return { jsonrpc: "2.0", id: req.id, result: "0x2f25b31200" };
      if (req.id === "erc8004Symbol") return { jsonrpc: "2.0", id: req.id, result: encodeAbiShortString("AGENT") };
      if (req.id === "textileCode") return { jsonrpc: "2.0", id: req.id, result: `0x${"ab".repeat(6888)}` };
      if (req.id === "mentoCode") return { jsonrpc: "2.0", id: req.id, result: `0x${"cd".repeat(1200)}` };
      if (req.id === "altanaKeystoreCode") return { jsonrpc: "2.0", id: req.id, result: `0x${"ef".repeat(8756)}` };
      if (req.id === "altanaControllerCode") return { jsonrpc: "2.0", id: req.id, result: `0x${"11".repeat(3609)}` };
      return { jsonrpc: "2.0", id: req.id, result: "0x" };
    });
    return makeJsonResponse(results);
  };

  const snap = await getNetworkSnapshot({ fetchImpl: mockFetch });
  assert.equal(snap.chainId, CELO_CHAIN_ID);
  assert.equal(snap.caip2, "eip155:42220");
  assert.equal(snap.blockNumber, 0x501c5b0);
  assert.equal(snap.erc8004Registry.symbol, "AGENT");
  assert.equal(snap.textileReactorCodeBytes, 6888);
  assert.equal(snap.altanaKeystoreCodeBytes, 8756);
  assert.equal(snap.altanaControllerCodeBytes, 3609);
});

test("OFFLINE MOCK TEXTILE FX: fetchTextileLiveTickers parses live bids and falls back gracefully offline", async () => {
  const mockLive = async () =>
    makeJsonResponse([
      {
        ticker_id: "USDT_NGN",
        base_currency: "USDT",
        target_currency: "NGN",
        last_price: "1452.35",
        bid: "1451.97",
        ask: "1451.84",
        base_volume: "2859255.48",
      },
      {
        ticker_id: "USDT_MXN",
        base_currency: "USDT",
        target_currency: "MXN",
        last_price: "19.7880",
        bid: "0",
        ask: "0",
        base_volume: "0",
      },
    ]);

  const live = await fetchTextileLiveTickers({ fetchImpl: mockLive });
  assert.equal(live.isLive, true);
  assert.equal(live.celoCorridors.cNGN.liquidityStatus, "FILLABLE_NOW");
  assert.equal(live.celoCorridors.cNGN.bid, 1451.97);
  assert.equal(live.celoCorridors.wMXN.liquidityStatus, "INDICATIVE_ONLY");

  const offline = await fetchTextileLiveTickers({
    fetchImpl: async () => {
      throw new Error("ENOTFOUND offline sandbox");
    },
  });
  assert.equal(offline.isLive, false);
  assert.equal(offline.celoCorridors.cNGN.liquidityStatus, "FILLABLE_NOW");
  assert.ok(offline.celoCorridors.wBRL.bid > 0);
});

test("OFFLINE TEXTILE RFQ + RIPIO RAMP + LIVE BID PRICING: generates exact v2 envelope and savings", () => {
  const q = computeCorridorQuote({
    sellSymbol: "USD₮",
    buySymbol: "wARS",
    sellAmountHuman: 200,
    usdRates: { USD: 1, ARS: 1745 },
    textileTickers: FALLBACK_TEXTILE_TICKERS,
  });
  assert.equal(q.pricingMode, "textile-live-bid");
  assert.equal(q.liquidityStatus, "FILLABLE_NOW");
  assert.equal(q.fx.executionRate, FALLBACK_TEXTILE_TICKERS.USDT_WARS.bid);
  assert.equal(q.textileRfqRequest.body.chainId, 42220);
  assert.equal(q.textileRfqRequest.body.includeAttribution, false);
  assert.ok(q.payout.ripioRampUrl.startsWith("https://ramp.ripio.com/?country=AR&chain=42220&token=WARS"));
  assert.ok(q.legacyBankComparison.estimatedSavingsUsd > 25);

  const nonRipio = buildRipioRampUrl({ buySymbol: "cNGN", humanAmount: 100000, recipient: DEFAULT_PAYOUT_WALLET });
  assert.equal(nonRipio, null);

  const rfq = buildTextileRfqRequest({
    sellSymbol: "USD₮",
    buySymbol: "cNGN",
    sellAmountAtomic: "250000000",
    taker: DEFAULT_PAYOUT_WALLET,
  });
  assert.equal(rfq.settlementReactor, CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR);
});

test("OFFLINE ALTANA SESSION SPEC, REVOCATION & MULTI-CORRIDOR PAYROLL BATCH", () => {
  const spec = buildAltanaSessionSpec({ spendCapUsd: 1000, period: "week", feeCurrency: "USD₮" });
  assert.equal(spec.chainId, 42220);
  assert.equal(spec.keyStore, ALTANA_CELO_CONFIG.keyStore);
  assert.equal(spec.grantSessionParams.permissions.spend[0].limitAtomic, "1000000000");
  assert.deepEqual(spec.wireAttributionOrder, ["altana", "celo_649f522e1955", "novacorridor"]);

  const revokedDecision = evaluateAltanaSessionPolicy({
    usdAmount: 50,
    targetContract: CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR,
    sessionPolicy: { spendCapUsd: 1000, revoked: true },
  });
  assert.equal(revokedDecision.approved, false);
  assert.equal(revokedDecision.sessionActive, false);
  assert.deepEqual(revokedDecision.reasons, ["SESSION_REVOKED"]);

  // Default payroll scenario totals $1,050 (320 + 280 + 240 + 210); with $1,000 cap, first 3 approve ($840) and 4th blocks!
  const batch = planPayrollBatch({
    textileTickers: FALLBACK_TEXTILE_TICKERS,
    altanaSessionPolicy: { spendCapUsd: 1000, spentInPeriodUsd: 0 },
  });
  assert.equal(batch.summary.approvedCount, 3);
  assert.equal(batch.summary.blockedCount, 1);
  assert.equal(batch.summary.totalApprovedUsd, 840);
  assert.equal(batch.summary.remainingCapUsd, 160);
  assert.ok(batch.summary.totalSavingsVsSwiftUsd > 90);
  assert.deepEqual(batch.items[3].quote.altanaPolicy.reasons, ["SPEND_CAP_EXCEEDED"]);
  assert.deepEqual(fromDataSuffix(batch.items[0].quote.payout.erc8021TaggedCalldata).codes, ["celo_649f522e1955"]);

  // Revoking session key immediately blocks 100% of batch items
  const revokedBatch = planPayrollBatch({
    textileTickers: FALLBACK_TEXTILE_TICKERS,
    altanaSessionPolicy: { spendCapUsd: 1000, spentInPeriodUsd: 0, revoked: true },
  });
  assert.equal(revokedBatch.summary.approvedCount, 0);
  assert.equal(revokedBatch.summary.blockedCount, 4);
  assert.equal(revokedBatch.summary.revoked, true);
});

test("OFFLINE MOCK PREFLIGHT + X402 + FX FALLBACK: full pipeline runs deterministically without network", async () => {
  const challengeB64 = Buffer.from(
    JSON.stringify({
      x402Version: 2,
      resource: { serviceName: "NovaCraft Token Risk Brief" },
      accepts: [{ scheme: "exact", network: "eip155:8453", amount: "20000", payTo: DEFAULT_PAYOUT_WALLET }],
    }),
    "utf8",
  ).toString("base64");

  const mockFetch = async (url, init) => {
    const u = String(url);
    if (u.includes("forno.celo.org")) {
      const batch = JSON.parse(init.body);
      return makeJsonResponse(
        batch.map((r) => {
          if (r.id === "code") return { jsonrpc: "2.0", id: r.id, result: "0x60806040" };
          if (r.id === "symbol") return { jsonrpc: "2.0", id: r.id, result: encodeAbiShortString("USDC") };
          if (r.id === "decimals") return { jsonrpc: "2.0", id: r.id, result: "0x06" };
          if (r.id === "totalSupply") return { jsonrpc: "2.0", id: r.id, result: "0x3b9aca00" };
          return { jsonrpc: "2.0", id: r.id, result: "0x" };
        }),
      );
    }
    if (u.includes("api.x402.celo.org")) {
      return makeJsonResponse({
        kinds: [
          {
            x402Version: 2,
            network: "eip155:42220",
            extra: {
              supportedAssets: [
                {
                  symbol: "USDC",
                  asset: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
                  decimals: 6,
                  assetTransferMethod: "eip3009",
                },
              ],
            },
          },
        ],
      });
    }
    if (u.includes("dexscreener.com")) {
      return makeJsonResponse({
        pairs: [
          {
            chainId: "celo",
            dexId: "uniswap",
            pairAddress: "0x1111111111111111111111111111111111111111",
            baseToken: { symbol: "USDC" },
            quoteToken: { symbol: "USD₮" },
            priceUsd: "1.000",
            liquidity: { usd: 4200000 },
            volume: { h24: 1850000 },
          },
        ],
      });
    }
    if (u.includes("gopluslabs.io")) {
      return makeJsonResponse({ code: 4000, message: "chain_id not supported" });
    }
    if (u.endsWith("/health")) {
      return makeJsonResponse({ ok: true });
    }
    if (u.includes("/api/v1/token-risk-brief")) {
      return makeJsonResponse({}, { status: 402, headers: { "payment-required": challengeB64 } });
    }
    throw new Error(`Unexpected mock URL: ${u}`);
  };

  const [tok, x402, dex, gate, report, fxFallback] = await Promise.all([
    getTokenOnchainSnapshot("USDC", null, { fetchImpl: mockFetch }),
    fetchCeloX402Capabilities({ fetchImpl: mockFetch }),
    fetchDexScreenerCeloTelemetry("0xcebA9300f2b948710d2653dD7B07f33A8B32118C", { fetchImpl: mockFetch }),
    probeCloudRunX402PaymentGate("0xcebA9300f2b948710d2653dD7B07f33A8B32118C", { fetchImpl: mockFetch }),
    runRiskPreflight("0xcebA9300f2b948710d2653dD7B07f33A8B32118C", { fetchImpl: mockFetch }),
    fetchLiveUsdRates({
      fetchImpl: async () => {
        throw new Error("offline");
      },
    }),
  ]);

  assert.equal(tok.decimals, 6);
  assert.equal(x402.ok, true);
  assert.equal(dex.celoPairCount, 1);
  assert.equal(gate.httpStatus, 402);
  assert.equal(report.verdict, "LOW_RISK_READY");
  assert.equal(report.riskScore, 0);
  assert.equal(fxFallback.isLive, false);
  assert.ok(fxFallback.rates.NGN > 1000);
});

test("OFFLINE CLI SMOKE: payroll, quote, altana-policy, and validate-8004 run cleanly without network", () => {
  const payrollOut = JSON.parse(
    execFileSync(process.execPath, ["src/cli.mjs", "payroll", "1000", "--offline"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    }),
  );
  assert.equal(payrollOut.summary.approvedCount, 3);
  assert.equal(payrollOut.summary.blockedCount, 1);

  const quoteOut = JSON.parse(
    execFileSync(process.execPath, ["src/cli.mjs", "quote", "USD₮", "cNGN", "250", "--offline"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    }),
  );
  assert.equal(quoteOut.executionVenue, "Textile FX RFQ");
  assert.equal(quoteOut.pricingMode, "textile-live-bid");

  const validOut = JSON.parse(
    execFileSync(process.execPath, ["src/cli.mjs", "validate-8004", "docs/.well-known/agent-card.json"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    }),
  );
  assert.equal(validOut.valid, true);
});

test("USDC->cNGN routes via Textile FX USDC_NGN ticker and indicative corridors emit fallbackRail guidance", () => {
  assert.equal(resolveTextileTickerId("USDC", "cNGN"), "USDC_NGN");
  assert.equal(resolveTextileTickerId("USD₮", "wBRL"), "USDT_WBRL");
  assert.equal(resolveTextileTickerId("USDC", "KESm"), null);

  const usdcNgn = computeCorridorQuote({
    sellSymbol: "USDC",
    buySymbol: "cNGN",
    sellAmountHuman: 100,
    textileTickers: FALLBACK_TEXTILE_TICKERS,
  });
  assert.equal(usdcNgn.executionVenue, "Textile FX RFQ");
  assert.equal(usdcNgn.pricingMode, "textile-live-bid");
  assert.equal(usdcNgn.textileTicker.tickerId, "USDC_NGN");
  assert.equal(usdcNgn.fallbackRail, null);

  const weekendBrl = getCorridorFallbackRail("wBRL", "INDICATIVE_ONLY");
  assert.equal(weekendBrl.recommendedAction, "ROUTE_VIA_MENTO_24_7_AMM");
  assert.equal(weekendBrl.fallbackTokenSymbol, "BRLm");
  assert.equal(weekendBrl.settlementContract, CELO_PROTOCOLS.MENTO_BROKER_PROXY);

  const indicativeMxn = computeCorridorQuote({
    sellSymbol: "USD₮",
    buySymbol: "wMXN",
    sellAmountHuman: 100,
    textileTickers: FALLBACK_TEXTILE_TICKERS,
  });
  assert.equal(indicativeMxn.liquidityStatus, "INDICATIVE_ONLY");
  assert.equal(indicativeMxn.fallbackRail.recommendedAction, "QUEUE_FOR_ACTIVE_RFQ_WINDOW");
});

test("Tamper-evident SHA-256 payroll audit receipt verifies deterministically and catches 1-cent edits", () => {
  const fixedNow = Date.parse("2026-12-06T03:00:00Z");
  const planA = planPayrollBatch({
    textileTickers: FALLBACK_TEXTILE_TICKERS,
    altanaSessionPolicy: { spendCapUsd: 1000, spentInPeriodUsd: 0 },
    nowMs: fixedNow,
  });
  const planB = planPayrollBatch({
    textileTickers: FALLBACK_TEXTILE_TICKERS,
    altanaSessionPolicy: { spendCapUsd: 1000, spentInPeriodUsd: 0 },
    nowMs: fixedNow,
  });
  assert.ok(planA.auditDigest.startsWith("sha256:"));
  assert.equal(planA.auditDigest, planB.auditDigest);
  assert.equal(verifyPayrollAuditReceipt(planA).valid, true);

  // Tampering a single payout breaks verification immediately
  const tampered = structuredClone(planA);
  tampered.items[0].quote.sellToken.amountAtomic = "320010000";
  const check = verifyPayrollAuditReceipt(tampered);
  assert.equal(check.valid, false);
  assert.equal(check.reason, "DIGEST_MISMATCH");

  // CLI verify-receipt roundtrip
  const tmpFile = path.join(os.tmpdir(), `novacorridor-receipt-${Date.now()}.json`);
  fs.writeFileSync(tmpFile, JSON.stringify(planA, null, 2));
  try {
    const cliVerify = JSON.parse(
      execFileSync(process.execPath, ["src/cli.mjs", "verify-receipt", tmpFile], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      }),
    );
    assert.equal(cliVerify.valid, true);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});

test("Adversarial Altana batch attacks: rogue contract, expired key, and malformed negative cap all block cleanly", () => {
  const rogueCli = JSON.parse(
    execFileSync(process.execPath, ["src/cli.mjs", "payroll", "1500", "--rogue", "--offline"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    }),
  );
  assert.equal(rogueCli.summary.approvedCount, 4);
  assert.equal(rogueCli.summary.blockedCount, 1);
  assert.deepEqual(rogueCli.items[4].quote.altanaPolicy.reasons, ["CONTRACT_NOT_ALLOWLISTED"]);

  const expiredCli = JSON.parse(
    execFileSync(process.execPath, ["src/cli.mjs", "payroll", "1500", "--expired", "--offline"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    }),
  );
  assert.equal(expiredCli.summary.approvedCount, 0);
  assert.equal(expiredCli.summary.blockedCount, 4);
  assert.equal(expiredCli.summary.expired, true);
  assert.deepEqual(expiredCli.items[0].quote.altanaPolicy.reasons, ["SESSION_EXPIRED"]);

  const badCap = evaluateAltanaBatchPolicy(
    [{ id: "x", usdAmount: 10, targetContract: CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR }],
    { spendCapUsd: -100, spentInPeriodUsd: 0 },
  );
  assert.equal(badCap.approvedCount, 0);
  assert.equal(badCap.blockedCount, 1);
  assert.equal(badCap.remainingCapUsd, 0);
  assert.deepEqual(badCap.decisions[0].decision.reasons, ["INVALID_POLICY_INPUT"]);
});

test("Browser-mode Cloud Run x402 challenge prioritizes Celo Mainnet eip155:42220 alongside Base", async () => {
  const prevWin = globalThis.window;
  globalThis.window = {};
  try {
    const res = await probeCloudRunX402PaymentGate();
    assert.equal(res.ok, true);
    assert.equal(res.httpStatus, 402);
    assert.equal(res.paymentChallenge.accepts[0].network, "eip155:42220");
    assert.equal(res.paymentChallenge.accepts[0].facilitator, "https://api.x402.celo.org");
    assert.equal(res.paymentChallenge.accepts[1].network, "eip155:8453");
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test("Zero-drift version & manifest invariant across package.json, agent-card.json, and docs/index.html", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const card = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "docs/.well-known/agent-card.json"), "utf8"));
  const html = fs.readFileSync(path.join(REPO_ROOT, "docs/index.html"), "utf8");
  assert.equal(card.version, pkg.version);
  assert.ok(html.includes(`NovaCorridor v${pkg.version.slice(0, 3)}`), "docs/index.html footer version matches package.json");
  assert.ok(html.includes("textile-market-strip"), "Textile FX market depth strip present");
  assert.ok(html.includes("payroll-digest"), "SHA-256 audit digest UI present");
});
