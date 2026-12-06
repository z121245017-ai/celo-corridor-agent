#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_PAYROLL_SCENARIO,
  FALLBACK_TEXTILE_TICKERS,
  FALLBACK_USD_RATES,
  buildAltanaSessionSpec,
  buildNovaCorridorManifest,
  computeCorridorQuote,
  fetchLiveUsdRates,
  fetchTextileLiveTickers,
  fromDataSuffix,
  getNetworkSnapshot,
  planPayrollBatch,
  runRiskPreflight,
  toDataSuffix,
  validateErc8004Manifest,
  verifyPayrollAuditReceipt,
} from "./index.mjs";

const rawArgs = process.argv.slice(2);
const offline = rawArgs.includes("--offline");
const args = rawArgs.filter((a) => a !== "--offline");
const [cmd, ...rest] = args;

async function main() {
  switch (cmd) {
    case "status": {
      const snap = await getNetworkSnapshot();
      console.log(JSON.stringify(snap, null, 2));
      break;
    }
    case "tickers": {
      const tickers = offline
        ? { source: "offline-snapshot", isLive: false, celoCorridors: FALLBACK_TEXTILE_TICKERS }
        : await fetchTextileLiveTickers();
      console.log(JSON.stringify(tickers, null, 2));
      break;
    }
    case "quote": {
      const [sell = "USD₮", buy = "cNGN", amount = "250", recipient] = rest;
      const [net, fx, textile] = offline
        ? [
            { gasPriceWei: "202500000000" },
            { rates: FALLBACK_USD_RATES, source: "offline-benchmark" },
            { celoCorridors: FALLBACK_TEXTILE_TICKERS },
          ]
        : await Promise.all([
            getNetworkSnapshot().catch(() => ({ gasPriceWei: "202500000000" })),
            fetchLiveUsdRates(),
            fetchTextileLiveTickers(),
          ]);
      const quote = computeCorridorQuote({
        sellSymbol: sell,
        buySymbol: buy,
        sellAmountHuman: Number(amount),
        ...(recipient ? { recipient } : {}),
        usdRates: fx.rates,
        rateSource: fx.source,
        textileTickers: textile.celoCorridors,
        gasPriceWei: net.gasPriceWei,
      });
      console.log(JSON.stringify(quote, null, 2));
      break;
    }
    case "payroll": {
      const capArg = rest.find((a) => !a.startsWith("--"));
      const capUsd = Number(capArg ?? 1000);
      const revoked = rest.includes("--revoked");
      const expired = rest.includes("--expired");
      const rogue = rest.includes("--rogue");
      const [net, fx, textile] = offline
        ? [
            { gasPriceWei: "202500000000" },
            { rates: FALLBACK_USD_RATES, source: "offline-benchmark" },
            { celoCorridors: FALLBACK_TEXTILE_TICKERS },
          ]
        : await Promise.all([
            getNetworkSnapshot().catch(() => ({ gasPriceWei: "202500000000" })),
            fetchLiveUsdRates(),
            fetchTextileLiveTickers(),
          ]);
      const items = DEFAULT_PAYROLL_SCENARIO.items.map((x) => ({ ...x }));
      if (rogue) {
        items.push({
          id: "inv-rogue-test",
          contractor: "Unallowlisted Router Probe (Adversarial)",
          role: "Security Guardrail Test",
          sellSymbol: "USD₮",
          buySymbol: "cNGN",
          sellAmountHuman: 50,
          targetContractOverride: "0x000000000000000000000000000000000000dEaD",
        });
      }
      const plan = planPayrollBatch({
        items,
        usdRates: fx.rates,
        rateSource: fx.source,
        textileTickers: textile.celoCorridors,
        gasPriceWei: net.gasPriceWei,
        altanaSessionPolicy: {
          spendCapUsd: capUsd,
          spentInPeriodUsd: 0,
          revoked,
          ...(expired ? { expiresAtIso: "2020-01-01T00:00:00Z" } : {}),
        },
      });
      console.log(JSON.stringify(plan, null, 2));
      break;
    }
    case "verify-receipt": {
      const target = rest[0];
      if (!target) {
        console.error("Usage: node src/cli.mjs verify-receipt <path/to/receipt.json>");
        process.exit(1);
      }
      const receipt = JSON.parse(fs.readFileSync(path.resolve(target), "utf8"));
      const result = verifyPayrollAuditReceipt(receipt);
      console.log(JSON.stringify(result, null, 2));
      if (!result.valid) process.exit(1);
      break;
    }
    case "altana-policy": {
      const capUsd = Number(rest[0] ?? 1000);
      const period = rest[1] ?? "week";
      const feeCurrency = rest[2] ?? "USD₮";
      console.log(JSON.stringify(buildAltanaSessionSpec({ spendCapUsd: capUsd, period, feeCurrency }), null, 2));
      break;
    }
    case "preflight": {
      const [addr = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e"] = rest;
      const report = await runRiskPreflight(addr);
      console.log(JSON.stringify(report, null, 2));
      break;
    }
    case "encode-8021": {
      const codes = rest.length ? rest : ["celo_649f522e1955"];
      console.log(JSON.stringify({ codes, suffix: toDataSuffix(codes) }, null, 2));
      break;
    }
    case "decode-8021": {
      const [hex] = rest;
      console.log(JSON.stringify(fromDataSuffix(hex), null, 2));
      break;
    }
    case "validate-8004": {
      const filePath = rest[0]
        ? path.resolve(rest[0])
        : path.resolve(process.cwd(), "docs/.well-known/agent-card.json");
      const doc = fs.existsSync(filePath)
        ? JSON.parse(fs.readFileSync(filePath, "utf8"))
        : buildNovaCorridorManifest();
      console.log(JSON.stringify(validateErc8004Manifest(doc), null, 2));
      break;
    }
    default: {
      console.log(`NovaCorridor CLI (Celo Mainnet eip155:42220)
Usage:
  node src/cli.mjs status
  node src/cli.mjs tickers [--offline]
  node src/cli.mjs quote [sell=USD₮] [buy=cNGN] [amount=250] [recipient] [--offline]
  node src/cli.mjs payroll [sessionCapUsd=1000] [--revoked] [--expired] [--rogue] [--offline]
  node src/cli.mjs verify-receipt <path/to/receipt.json>
  node src/cli.mjs altana-policy [capUsd=1000] [period=week] [feeCurrency=USD₮]
  node src/cli.mjs preflight [address]
  node src/cli.mjs encode-8021 [code...]
  node src/cli.mjs decode-8021 <calldataHex>
  node src/cli.mjs validate-8004 [path/to/agent-card.json]`);
      process.exit(cmd ? 1 : 0);
    }
  }
}

main().catch((err) => {
  console.error("ERROR:", err.message);
  process.exit(1);
});
