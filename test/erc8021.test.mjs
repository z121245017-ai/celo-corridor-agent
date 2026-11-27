import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  ERC_8021_MARKER,
  appendDataSuffix,
  codeFromHostname,
  codeFromRepo,
  fromDataSuffix,
  sha256Hex,
  toDataSuffix,
} from "../docs/lib/erc8021.mjs";

test("sha256Hex matches Node crypto SHA-256 bit-for-bit", () => {
  for (const sample of ["", "z121245017-ai/celo-corridor-agent", "novacorridor.celo.org", "abc".repeat(30)]) {
    const expected = crypto.createHash("sha256").update(sample, "utf8").digest("hex");
    assert.equal(sha256Hex(sample), expected);
  }
});

test("toDataSuffix matches official ox/erc8021 bc_c4zqoeov test vector", () => {
  const suffix = toDataSuffix("bc_c4zqoeov");
  assert.equal(
    suffix,
    "0x62635f63347a716f656f760b0080218021802180218021802180218021",
  );
  const decoded = fromDataSuffix(suffix);
  assert.deepEqual(decoded.codes, ["bc_c4zqoeov"]);
  assert.equal(decoded.schemaId, 0);
  assert.equal(decoded.codesLength, 11);
  assert.equal(decoded.marker, ERC_8021_MARKER);
});

test("roundtrip encode/decode single and multiple codes onto ERC-20 calldata", () => {
  const transferCalldata =
    "0xa9059cbb000000000000000000000000445f7447532d3e9300194e289c7c023a5f3cfc9e0000000000000000000000000000000000000000000000000000000000989680";
  const repoCode = codeFromRepo("https://github.com/z121245017-ai/celo-corridor-agent.git");
  assert.match(repoCode, /^celo_[0-9a-f]{12}$/);

  const tagged = appendDataSuffix(transferCalldata, [repoCode, "novacorridor"]);
  assert.ok(tagged.startsWith(transferCalldata));
  assert.ok(tagged.endsWith("80218021802180218021802180218021"));

  const parsed = fromDataSuffix(tagged);
  assert.equal(parsed.supported, true);
  assert.deepEqual(parsed.codes, [repoCode, "novacorridor"]);
  assert.equal(parsed.baseCalldata, transferCalldata);

  // Merging a duplicate + new code deduplicates cleanly
  const merged = appendDataSuffix(tagged, ["novacorridor", "textile_fx"]);
  const reparsed = fromDataSuffix(merged);
  assert.deepEqual(reparsed.codes, [repoCode, "novacorridor", "textile_fx"]);
  assert.equal(reparsed.baseCalldata, transferCalldata);
});

test("codeFromHostname strips www. and rejects invalid inputs", () => {
  assert.equal(codeFromHostname("www.MiniPay.xyz"), codeFromHostname("minipay.xyz"));
  assert.throws(() => toDataSuffix("INVALID-UPPER"), /invalid code/i);
  assert.throws(() => toDataSuffix(""), /invalid code/i);
  assert.throws(() => toDataSuffix([]), /at least one code/i);
  assert.equal(fromDataSuffix("0xa9059cbb"), null);
});
