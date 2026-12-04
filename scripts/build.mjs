#!/usr/bin/env node
/**
 * Deterministic, 100% offline build & verification pipeline for NovaCorridor.
 * 1. Syntax-checks all ESM modules (docs/lib, src, scripts, test).
 * 2. Generates & validates canonical ERC-8004 manifests under docs/.
 * 3. Runs ERC-8021 Schema 0 wire self-test against official ox/erc8021 vector.
 * 4. Emits dist/build-manifest.json with SHA-256 digests of all shipped assets.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  ALTANA_CELO_CONFIG,
  CELO_CAIP2,
  CELO_PROTOCOLS,
  LIVE_AGENT_PROOF,
  buildNovaCorridorManifest,
  fromDataSuffix,
  toDataSuffix,
  validateErc8004Manifest,
} from "../src/index.mjs";

const root = path.resolve(import.meta.dirname, "..");

function collectMjs(dir) {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) return [];
  const out = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectMjs(rel));
    } else if (entry.name.endsWith(".mjs")) {
      out.push(rel);
    }
  }
  return out.sort();
}

function sha256File(relPath) {
  const buf = fs.readFileSync(path.join(root, relPath));
  return crypto.createHash("sha256").update(buf).digest("hex");
}

// 1. Syntax-check every .mjs module
const modules = [
  ...collectMjs("docs/lib"),
  ...collectMjs("src"),
  ...collectMjs("scripts"),
  ...collectMjs("test"),
];
for (const rel of modules) {
  execFileSync(process.execPath, ["--check", path.join(root, rel)], { stdio: "inherit" });
}

// 2. Sync & validate ERC-8004 manifests
const manifest = buildNovaCorridorManifest();
const check = validateErc8004Manifest(manifest);
if (!check.valid || check.warnings.length > 0) {
  throw new Error(`ERC-8004 manifest invalid: ${JSON.stringify(check)}`);
}
const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`;
const manifestTargets = [
  "docs/.well-known/agent-card.json",
  "docs/.well-known/agent-registration.json",
  "docs/agent.json",
];
for (const rel of manifestTargets) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, manifestJson, "utf8");
}

// 3. Self-test ERC-8021 Schema 0 wire encoding
const oxVec = toDataSuffix("bc_c4zqoeov");
if (oxVec !== "0x62635f63347a716f656f760b0080218021802180218021802180218021") {
  throw new Error(`ERC-8021 vector mismatch: ${oxVec}`);
}
const builderSuffix = toDataSuffix(LIVE_AGENT_PROOF.builderTag);
const parsedBuilder = fromDataSuffix(builderSuffix);
if (!parsedBuilder?.supported || parsedBuilder.codes[0] !== LIVE_AGENT_PROOF.builderTag) {
  throw new Error(`ERC-8021 builder tag roundtrip failed: ${builderSuffix}`);
}

// 4. Emit deterministic dist/build-manifest.json
const shippedAssets = [
  "docs/index.html",
  "docs/icon.svg",
  ...manifestTargets,
  ...collectMjs("docs/lib"),
  ...collectMjs("src"),
];
const hashes = Object.fromEntries(shippedAssets.map((rel) => [rel, sha256File(rel)]));
const buildManifest = {
  name: "celo-corridor-agent",
  version: manifest.version,
  network: CELO_CAIP2,
  erc8004: {
    agentId: LIVE_AGENT_PROOF.agentId,
    registry: CELO_PROTOCOLS.ERC8004_IDENTITY_REGISTRY,
    mintTxHash: LIVE_AGENT_PROOF.mintTxHash,
    mintBlock: LIVE_AGENT_PROOF.mintBlock,
    schemaValid: check.valid,
  },
  erc8021: {
    builderTag: LIVE_AGENT_PROOF.builderTag,
    suffixHex: builderSuffix,
  },
  protocols: {
    textileLimitOrderReactor: CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR,
    mentoBrokerProxy: CELO_PROTOCOLS.MENTO_BROKER_PROXY,
    altanaKeyStore: ALTANA_CELO_CONFIG.keyStore,
    altanaKeyStoreController: ALTANA_CELO_CONFIG.keyStoreController,
  },
  checkedModulesCount: modules.length,
  assets: hashes,
};

const distDir = path.join(root, "dist");
fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(path.join(distDir, "build-manifest.json"), `${JSON.stringify(buildManifest, null, 2)}\n`, "utf8");

console.log(
  `[build] OK — syntax-checked ${modules.length} ESM modules, synced 3 ERC-8004 manifests (agentId #${LIVE_AGENT_PROOF.agentId}), verified ERC-8021 (${LIVE_AGENT_PROOF.builderTag}), wrote dist/build-manifest.json.`,
);
