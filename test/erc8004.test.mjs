import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ERC8004_REGISTRATION_TYPE,
  buildNovaCorridorManifest,
  validateErc8004Manifest,
} from "../docs/lib/erc8004.mjs";
import { codeFromRepo } from "../docs/lib/erc8021.mjs";

test("buildNovaCorridorManifest produces valid ERC-8004 registration-v1 schema", () => {
  const manifest = buildNovaCorridorManifest({
    agentId: 42,
    attributionCode: codeFromRepo("z121245017-ai/celo-corridor-agent"),
  });
  const check = validateErc8004Manifest(manifest);
  assert.equal(check.valid, true);
  assert.deepEqual(check.errors, []);
  assert.equal(manifest.type, ERC8004_REGISTRATION_TYPE);
  assert.equal(manifest.x402Support, true);
  assert.match(manifest.registrations[0].agentRegistry, /^eip155:42220:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432$/);
});

test("validateErc8004Manifest catches missing required fields and malformed registry", () => {
  const bad = { type: "wrong", name: "", services: [], registrations: [{ agentId: -1, agentRegistry: "bad" }] };
  const check = validateErc8004Manifest(bad);
  assert.equal(check.valid, false);
  assert.ok(check.errors.length >= 5);
});

test("hosted docs/.well-known/agent-card.json and docs/agent.json match and validate", () => {
  const root = path.resolve(import.meta.dirname, "..");
  for (const rel of ["docs/agent.json", "docs/.well-known/agent-card.json", "docs/.well-known/agent-registration.json"]) {
    const full = path.join(root, rel);
    assert.ok(fs.existsSync(full), `Missing ${rel}`);
    const parsed = JSON.parse(fs.readFileSync(full, "utf8"));
    const check = validateErc8004Manifest(parsed);
    assert.equal(check.valid, true, `${rel} errors: ${check.errors.join("; ")}`);
    assert.equal(parsed.registrations[0].agentId, 10155, `${rel} must carry live ERC-8004 agentId 10155`);
    assert.deepEqual(check.warnings, [], `${rel} unexpected warnings: ${check.warnings.join("; ")}`);
  }
});
