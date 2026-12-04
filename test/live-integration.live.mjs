import test from "node:test";
import assert from "node:assert/strict";
import { CELO_CHAIN_ID, getNetworkSnapshot, getTokenOnchainSnapshot } from "../docs/lib/celo-rpc.mjs";
import { fetchLiveUsdRates } from "../docs/lib/corridor-engine.mjs";
import { fetchTextileLiveTickers } from "../docs/lib/textile-fx.mjs";
import { fetchCeloX402Capabilities, probeCloudRunX402PaymentGate, runRiskPreflight } from "../docs/lib/risk-preflight.mjs";

test("LIVE RPC: forno.celo.org returns chainId 42220, ERC-8004, Textile, Mento & Altana KeyStore bytecode", async () => {
  const net = await getNetworkSnapshot();
  assert.equal(net.chainId, CELO_CHAIN_ID);
  assert.equal(net.caip2, "eip155:42220");
  assert.ok(net.blockNumber > 50_000_000, `Expected high Celo blockNumber, got ${net.blockNumber}`);
  assert.ok(BigInt(net.gasPriceWei) > 0n);
  assert.equal(net.erc8004Registry.symbol, "AGENT");
  assert.ok(net.textileReactorCodeBytes > 1000);
  assert.ok(net.mentoBrokerCodeBytes > 500);
  assert.ok(net.altanaKeystoreCodeBytes > 5000);
  assert.ok(net.altanaControllerCodeBytes > 2000);
});

test("LIVE RPC: verifies USD₮ (6 dec), cNGN (6 dec), IDRX (2 dec), wBRL (18 dec) on-chain", async () => {
  const [usdt, cngn, idrx, wbrl] = await Promise.all([
    getTokenOnchainSnapshot("USD₮"),
    getTokenOnchainSnapshot("cNGN"),
    getTokenOnchainSnapshot("IDRX"),
    getTokenOnchainSnapshot("wBRL"),
  ]);
  assert.equal(usdt.decimals, 6);
  assert.equal(cngn.symbol, "cNGN");
  assert.equal(cngn.decimals, 6);
  assert.equal(idrx.symbol, "IDRX");
  assert.equal(idrx.decimals, 2);
  assert.equal(wbrl.symbol, "wBRL");
  assert.equal(wbrl.decimals, 18);
  assert.ok(BigInt(usdt.totalSupplyAtomic) > 0n);
});

test("LIVE TEXTILE FX + FX + x402: api.textilecredit.com + open.er-api.com + api.x402.celo.org + Cloud Run", async () => {
  const [textile, fx, x402Celo, cloudRun, preflight] = await Promise.all([
    fetchTextileLiveTickers(),
    fetchLiveUsdRates(),
    fetchCeloX402Capabilities(),
    probeCloudRunX402PaymentGate("0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e"),
    runRiskPreflight("0xcebA9300f2b948710d2653dD7B07f33A8B32118C"),
  ]);
  assert.equal(textile.isLive, true);
  assert.ok(textile.totalTickers >= 10);
  assert.ok(textile.celoCorridors.cNGN.lastPrice > 100);
  assert.equal(fx.isLive, true);
  assert.ok(fx.rates.NGN > 100);
  assert.equal(x402Celo.ok, true);
  assert.ok(x402Celo.supportedAssets.length >= 10);
  assert.equal(cloudRun.ok, true);
  assert.equal(cloudRun.httpStatus, 402);
  assert.equal(cloudRun.paymentChallenge.x402Version, 2);
  assert.equal(preflight.verdict, "LOW_RISK_READY");
  assert.ok(preflight.dexTelemetry.celoPairCount > 0);
});
