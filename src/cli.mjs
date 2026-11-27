#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  buildNovaCorridorManifest,
  codeFromRepo,
  computeCorridorQuote,
  fetchLiveUsdRates,
  fromDataSuffix,
  getNetworkSnapshot,
  runRiskPreflight,
  toDataSuffix,
  validateErc8004Manifest,
} from "./index.mjs";

const [, , cmd, ...args] = process.argv;

async function main() {
  switch (cmd) {
    case "status": {
      const snap = await getNetworkSnapshot();
      console.log(JSON.stringify(snap, null, 2));
      break;
    }
    case "quote": {
      const [sell = "USD₮", buy = "cNGN", amount = "250", recipient] = args;
      const [net, fx] = await Promise.all([getNetworkSnapshot(), fetchLiveUsdRates()]);
      const quote = computeCorridorQuote({
        sellSymbol: sell,
        buySymbol: buy,
        sellAmountHuman: Number(amount),
        ...(recipient ? { recipient } : {}),
        usdRates: fx.rates,
        rateSource: fx.source,
        gasPriceWei: net.gasPriceWei,
      });
      console.log(JSON.stringify(quote, null, 2));
      break;
    }
    case "preflight": {
      const [addr = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e"] = args;
      const report = await runRiskPreflight(addr);
      console.log(JSON.stringify(report, null, 2));
      break;
    }
    case "encode-8021": {
      const codes = args.length ? args : [codeFromRepo("z121245017-ai/celo-corridor-agent")];
      console.log(JSON.stringify({ codes, suffix: toDataSuffix(codes) }, null, 2));
      break;
    }
    case "decode-8021": {
      const [hex] = args;
      console.log(JSON.stringify(fromDataSuffix(hex), null, 2));
      break;
    }
    case "validate-8004": {
      const filePath = args[0]
        ? path.resolve(args[0])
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
  node src/cli.mjs quote [sell=USD₮] [buy=cNGN] [amount=250] [recipient]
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
