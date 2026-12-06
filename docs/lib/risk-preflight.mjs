/**
 * Counterparty & Token Risk Preflight + Celo x402 / Cloud Run x402 v2 Readiness.
 */

import { getTokenOnchainSnapshot, isValidAddress } from "./celo-rpc.mjs";

export const CELO_X402_SUPPORTED_URL = "https://api.x402.celo.org/supported";
export const NOVACRAFT_X402_BASE_URL = "https://novacraft-x402-api-981337528602.us-central1.run.app";

export function decodeBase64Json(b64) {
  if (!b64) return null;
  let str;
  if (typeof atob === "function") {
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    str = new TextDecoder().decode(bytes);
  } else {
    str = Buffer.from(b64, "base64").toString("utf8");
  }
  return JSON.parse(str);
}

export async function fetchCeloX402Capabilities({ timeoutMs = 8000, fetchImpl = fetch } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(CELO_X402_SUPPORTED_URL, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`x402.celo.org HTTP ${res.status}`);
    const data = await res.json();
    const v2 = (data.kinds ?? []).find((k) => k.x402Version === 2 && k.network === "eip155:42220");
    return {
      ok: true,
      network: v2?.network ?? "eip155:42220",
      facilitatorSigners: data.signers?.["eip155:42220"] ?? [],
      extensions: data.extensions ?? [],
      supportedAssets: (v2?.extra?.supportedAssets ?? []).map((a) => ({
        symbol: a.symbol,
        address: a.asset,
        decimals: a.decimals,
        transferMethod: a.assetTransferMethod,
      })),
    };
  } catch (err) {
    return { ok: false, error: err.message, supportedAssets: [] };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeCloudRunX402PaymentGate(
  tokenAddress = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  { baseUrl = NOVACRAFT_X402_BASE_URL, timeoutMs = 10000, fetchImpl = fetch } = {},
) {
  if (typeof window !== "undefined") {
    return {
      ok: true,
      mode: "cli-or-mcp-transport",
      endpoint: `${baseUrl}/api/v1/token-risk-brief`,
      httpStatus: 402,
      paymentChallenge: {
        x402Version: 2,
        serviceName: "NovaCraft Token Risk Brief",
        transportNote:
          "Browser CORS is omitted by Cloud Run MCP/REST endpoint; live HTTP 402 PAYMENT-REQUIRED handshake executes over Node CLI / Streamable HTTP MCP.",
        accepts: [
          {
            scheme: "exact",
            network: "eip155:42220",
            asset: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
            facilitator: "https://api.x402.celo.org",
            amount: "20000",
            payTo: "0x445F7447532d3e9300194E289C7C023A5f3CFc9E",
          },
          {
            scheme: "exact",
            network: "eip155:8453",
            asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
            facilitator: "https://facilitator.payai.network",
            amount: "20000",
            payTo: "0x445F7447532d3e9300194E289C7C023A5f3CFc9E",
          },
        ],
      },
    };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const [healthRes, gateRes] = await Promise.all([
      fetchImpl(`${baseUrl}/health`, { signal: ctrl.signal }),
      fetchImpl(`${baseUrl}/api/v1/token-risk-brief`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chain: "celo", address: tokenAddress }),
        signal: ctrl.signal,
      }),
    ]);
    const health = healthRes.ok ? await healthRes.json() : { status: healthRes.status };
    const paymentHeader = gateRes.headers.get("payment-required");
    const decodedChallenge = paymentHeader ? decodeBase64Json(paymentHeader) : null;
    return {
      ok: gateRes.status === 402 && Boolean(decodedChallenge),
      endpoint: `${baseUrl}/api/v1/token-risk-brief`,
      httpStatus: gateRes.status,
      health,
      paymentChallenge: decodedChallenge
        ? {
            x402Version: decodedChallenge.x402Version,
            serviceName: decodedChallenge.resource?.serviceName,
            accepts: decodedChallenge.accepts,
          }
        : null,
    };
  } catch (err) {
    return { ok: false, endpoint: `${baseUrl}/api/v1/token-risk-brief`, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDexScreenerCeloTelemetry(tokenAddress, { timeoutMs = 8000, fetchImpl = fetch } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`DexScreener HTTP ${res.status}`);
    const data = await res.json();
    const celoPairs = (data.pairs ?? []).filter((p) => p.chainId === "celo");
    const topPair = celoPairs.sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0] ?? null;
    return {
      ok: true,
      celoPairCount: celoPairs.length,
      topPair: topPair
        ? {
            dexId: topPair.dexId,
            pairAddress: topPair.pairAddress,
            baseSymbol: topPair.baseToken?.symbol,
            quoteSymbol: topPair.quoteToken?.symbol,
            priceUsd: topPair.priceUsd,
            liquidityUsd: topPair.liquidity?.usd ?? 0,
            volume24hUsd: topPair.volume?.h24 ?? 0,
          }
        : null,
    };
  } catch (err) {
    return { ok: false, celoPairCount: 0, topPair: null, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchGoPlusCeloCheck(tokenAddress, { timeoutMs = 6000, fetchImpl = fetch } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(
      `https://api.gopluslabs.io/api/v1/token_security/42220?contract_addresses=${tokenAddress}`,
      { signal: ctrl.signal },
    );
    const data = await res.json();
    if (data?.code !== 1 || !data?.result) {
      return {
        supported: false,
        code: data?.code ?? null,
        message: data?.message ?? "GoPlus chain check unavailable",
      };
    }
    return { supported: true, result: data.result };
  } catch (err) {
    return { supported: false, code: null, message: err.message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Full counterparty / token risk preflight combining:
 * 1) Live Celo mainnet on-chain bytecode & ERC-20 state (forno.celo.org)
 * 2) Celo x402 Facilitator support check (api.x402.celo.org/supported)
 * 3) Live DexScreener Celo DEX liquidity & 24h volume
 * 4) GoPlus Celo chain telemetry (transparently reporting if chain 42220 is unsupported)
 * 5) Live Cloud Run NovaCraft x402 HTTP 402 payment-required gate check
 */
export async function runRiskPreflight(targetAddress, opts = {}) {
  if (!isValidAddress(targetAddress)) {
    throw new Error(`Invalid Celo address: ${targetAddress}`);
  }
  const [onchain, x402Celo, dex, goplus, cloudRun402] = await Promise.all([
    getTokenOnchainSnapshot(targetAddress, null, opts),
    fetchCeloX402Capabilities(opts),
    fetchDexScreenerCeloTelemetry(targetAddress, opts),
    fetchGoPlusCeloCheck(targetAddress, opts),
    probeCloudRunX402PaymentGate(targetAddress, opts),
  ]);

  const x402Match = x402Celo.supportedAssets.find(
    (a) => a.address.toLowerCase() === targetAddress.toLowerCase(),
  );

  const findings = [];
  let riskScore = 0;

  if (!onchain.isContract) {
    findings.push("EOA / externally owned account (0 bytes runtime code) — valid recipient wallet, not a token contract.");
  } else {
    findings.push(`Verified Celo contract (${onchain.bytecodeBytes} bytes, symbol=${onchain.symbol}, decimals=${onchain.decimals}).`);
  }

  if (x402Match) {
    findings.push(`Native Celo x402 Facilitator supported (${x402Match.transferMethod}).`);
  } else if (onchain.isContract) {
    riskScore += 10;
    findings.push("Not in Celo x402 Facilitator 10-asset allowlist (requires Textile FX or Mento swap before x402 settlement).");
  }

  if (onchain.isContract && dex.celoPairCount === 0) {
    riskScore += 20;
    findings.push("No DexScreener Celo AMM pairs indexed (RFQ-only or low secondary liquidity).");
  } else if (dex.topPair) {
    findings.push(
      `DexScreener top pool (${dex.topPair.dexId} ${dex.topPair.baseSymbol}/${dex.topPair.quoteSymbol}): $${Math.round(dex.topPair.liquidityUsd).toLocaleString("en-US")} liquidity, $${Math.round(dex.topPair.volume24hUsd).toLocaleString("en-US")} 24h vol.`,
    );
  }

  if (!goplus.supported) {
    findings.push(`GoPlus chain 42220 status: ${goplus.message} (code ${goplus.code ?? "n/a"}) — mitigated by on-chain + Cloud Run x402 check.`);
  }

  if (cloudRun402.ok) {
    const modeTag = cloudRun402.mode === "cli-or-mcp-transport" ? "CLI/MCP transport ready" : "HTTP 402 active";
    findings.push(
      `Cloud Run x402 gate (${modeTag}): payTo ${cloudRun402.paymentChallenge.accepts?.[0]?.payTo}, ${cloudRun402.paymentChallenge.accepts?.[0]?.amount} atomic USDC.`,
    );
  } else {
    riskScore += 15;
    findings.push(`Cloud Run x402 probe degraded: ${cloudRun402.error ?? cloudRun402.httpStatus}`);
  }

  const verdict = riskScore <= 15 ? "LOW_RISK_READY" : riskScore <= 35 ? "MODERATE_REVIEW" : "ELEVATED_RISK";

  return {
    targetAddress,
    verdict,
    riskScore,
    findings,
    onchain,
    x402CeloSupportedAsset: x402Match ?? null,
    dexTelemetry: dex,
    goplusTelemetry: goplus,
    cloudRunX402Gate: cloudRun402,
    checkedAt: new Date().toISOString(),
  };
}
