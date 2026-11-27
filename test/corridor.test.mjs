import test from "node:test";
import assert from "node:assert/strict";
import {
  CELO_PROTOCOLS,
  CELO_TOKENS,
  decodeAbiString,
  encodeErc20TransferCalldata,
  resolveToken,
} from "../docs/lib/celo-rpc.mjs";
import {
  computeCorridorQuote,
  evaluateAltanaSessionPolicy,
  formatAtomic,
  toAtomic,
} from "../docs/lib/corridor-engine.mjs";
import { fromDataSuffix } from "../docs/lib/erc8021.mjs";

test("token registry resolves aliases and preserves verified decimals (IDRX=2, cNGN=6, wBRL=18)", () => {
  assert.equal(resolveToken("USDT").address, CELO_TOKENS["USD₮"].address);
  assert.equal(resolveToken("cUSD").address, CELO_TOKENS.USDm.address);
  assert.equal(resolveToken("cKES").address, CELO_TOKENS.KESm.address);
  assert.equal(resolveToken("PUSO").address, CELO_TOKENS.PHPm.address);
  assert.equal(resolveToken("IDRX").decimals, 2);
  assert.equal(resolveToken("cNGN").decimals, 6);
  assert.equal(resolveToken("wBRL").decimals, 18);
});

test("toAtomic and formatAtomic preserve exact BigInt precision", () => {
  assert.equal(toAtomic("123.45", 2), 12345n);
  assert.equal(toAtomic("1.5", 6), 1500000n);
  assert.equal(toAtomic("2.25", 18), 2250000000000000000n);
  assert.equal(formatAtomic(12345n, 2), "123.45");
  assert.equal(formatAtomic(1500000n, 6), "1.5");
});

test("computeCorridorQuote routes USD₮->cNGN via Textile FX, calculates spread & appends ERC-8021 tag", () => {
  const q = computeCorridorQuote({
    sellSymbol: "USD₮",
    buySymbol: "cNGN",
    sellAmountHuman: 100,
    usdRates: { USD: 1, NGN: 1600 },
    gasPriceWei: "200000000000",
    attributionCode: "nova_corridor",
  });
  assert.equal(q.executionVenue, "Textile FX RFQ");
  assert.equal(q.settlementContract, CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR);
  assert.equal(q.sellToken.amountAtomic, "100000000"); // 100 * 10^6
  // 100 * 1600 * (1 - 28/10000) = 159,552 cNGN -> 159552000000 atomic (6 dec)
  assert.equal(q.buyToken.amountHuman, 159552);
  assert.equal(q.buyToken.amountAtomic, "159552000000");
  assert.equal(q.fx.spreadBps, 28);
  assert.equal(q.altanaPolicy.approved, true);

  const decoded = fromDataSuffix(q.payout.erc8021TaggedCalldata);
  assert.deepEqual(decoded.codes, ["nova_corridor"]);
  assert.equal(decoded.baseCalldata, q.payout.rawCalldata);
});

test("computeCorridorQuote routes USD₮->KESm via Mento Broker and handles IDRX 2 decimals", () => {
  const mentoQ = computeCorridorQuote({ sellSymbol: "USDC", buySymbol: "KESm", sellAmountHuman: 50 });
  assert.equal(mentoQ.executionVenue, "Mento Broker");
  assert.equal(mentoQ.settlementContract, CELO_PROTOCOLS.MENTO_BROKER_PROXY);

  const idrxQ = computeCorridorQuote({
    sellSymbol: "USD₮",
    buySymbol: "IDRX",
    sellAmountHuman: 10,
    usdRates: { USD: 1, IDR: 16000 },
  });
  // 10 * 16000 * (1 - 22/10000) = 159648.00 IDRX -> 15964800 atomic (2 dec)
  assert.equal(idrxQ.buyToken.amountAtomic, "15964800");
});

test("Altana session policy blocks spend above cap, expired keys, and unallowlisted contracts", () => {
  const overCap = evaluateAltanaSessionPolicy({
    usdAmount: 600,
    targetContract: CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR,
    sessionPolicy: { spendCapUsd: 500, spentInPeriodUsd: 0 },
  });
  assert.equal(overCap.approved, false);
  assert.equal(overCap.withinSpendCap, false);

  const badContract = evaluateAltanaSessionPolicy({
    usdAmount: 10,
    targetContract: "0x000000000000000000000000000000000000dead",
  });
  assert.equal(badContract.approved, false);
  assert.equal(badContract.contractAllowed, false);

  const expired = evaluateAltanaSessionPolicy({
    usdAmount: 10,
    targetContract: CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR,
    sessionPolicy: { expiresAtIso: "2020-01-01T00:00:00Z" },
  });
  assert.equal(expired.approved, false);
  assert.equal(expired.sessionNotExpired, false);
});

test("ABI string decoder and ERC-20 transfer encoder work cleanly", () => {
  const usdcHex =
    "0x000000000000000000000000000000000000000000000000000000000000002000000000000000000000000000000000000000000000000000000000000000045553444300000000000000000000000000000000000000000000000000000000";
  assert.equal(decodeAbiString(usdcHex), "USDC");
  const txData = encodeErc20TransferCalldata("0x445F7447532d3e9300194E289C7C023A5f3CFc9E", 1000000n);
  assert.equal(txData.length, 138);
  assert.ok(txData.startsWith("0xa9059cbb"));
});
