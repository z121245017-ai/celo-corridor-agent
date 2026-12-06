/**
 * ERC-8004 Trustless Agents Registration v1 Manifest Builder & Validator.
 * Spec: https://eips.ethereum.org/EIPS/eip-8004#registration-v1
 */

import {
  ALTANA_CELO_CONFIG,
  CELO_CAIP2,
  CELO_PROTOCOLS,
  DEFAULT_PAYOUT_WALLET,
  LIVE_AGENT_PROOF,
  isValidAddress,
} from "./celo-rpc.mjs";

export const ERC8004_REGISTRATION_TYPE = "https://eips.ethereum.org/EIPS/eip-8004#registration-v1";

export function buildNovaCorridorManifest({
  agentId = LIVE_AGENT_PROOF.agentId,
  pagesBaseUrl = "https://z121245017-ai.github.io/celo-corridor-agent",
  mcpEndpoint = "https://novacraft-x402-api-981337528602.us-central1.run.app/mcp",
  payoutWallet = DEFAULT_PAYOUT_WALLET,
  attributionCode = LIVE_AGENT_PROOF.builderTag,
} = {}) {
  return {
    type: ERC8004_REGISTRATION_TYPE,
    name: "NovaCorridor",
    description:
      "Autonomous Celo Mainnet FX Corridor, Multi-Currency Contractor Payroll, Counterparty Risk Preflight, Altana Session-Key Policy Guard, and x402 Settlement Agent.",
    version: "2.1.0",
    image: `${pagesBaseUrl}/icon.svg`,
    url: pagesBaseUrl,
    active: true,
    provider: {
      name: "NovaCraft Autonomous Labs",
      url: "https://github.com/z121245017-ai/celo-corridor-agent",
    },
    capabilities: {
      streaming: false,
      pushNotifications: false,
      erc8021Attribution: true,
      altanaSessionGuard: true,
      altanaKeyStore: ALTANA_CELO_CONFIG.keyStore,
      textileFxTickers: true,
      usdcNgnTextileCorridor: true,
      ripioOffRampLinks: true,
      tamperEvidentAuditReceipts: true,
      corridors: ["cNGN", "IDRX", "wBRL", "wARS", "wMXN", "wCOP", "KESm", "EURm", "BRLm", "PHPm"],
    },
    services: [
      {
        name: "web",
        endpoint: pagesBaseUrl,
        version: "2.1.0",
      },
      {
        name: "MCP",
        endpoint: mcpEndpoint,
        version: "2025-06-18",
        skills: ["token-risk-brief", "solidity-triage"],
      },
      {
        name: "x402",
        endpoint: "https://api.x402.celo.org",
        version: "2",
      },
      {
        name: "textile-fx",
        endpoint: "https://api.textilecredit.com/tickers",
        version: "2",
      },
      {
        name: "altana-relay",
        endpoint: ALTANA_CELO_CONFIG.relayUrl,
        version: "1",
      },
      {
        name: "wallet",
        endpoint: `${CELO_CAIP2}:${payoutWallet}`,
      },
    ],
    registrations: [
      {
        agentId,
        agentRegistry: `${CELO_CAIP2}:${CELO_PROTOCOLS.ERC8004_IDENTITY_REGISTRY}`,
      },
    ],
    supportedTrust: ["reputation", "crypto-economic"],
    x402Support: true,
    attribution: {
      standard: "ERC-8021",
      code: attributionCode,
    },
    onchainProof: {
      mintTxHash: LIVE_AGENT_PROOF.mintTxHash,
      mintBlock: LIVE_AGENT_PROOF.mintBlock,
      agentWallet: LIVE_AGENT_PROOF.agentWallet,
    },
  };
}

export function validateErc8004Manifest(manifest) {
  const errors = [];
  const warnings = [];
  if (!manifest || typeof manifest !== "object") {
    return { valid: false, errors: ["Manifest must be a JSON object"], warnings };
  }
  if (manifest.type !== ERC8004_REGISTRATION_TYPE) {
    errors.push(`type must equal ${ERC8004_REGISTRATION_TYPE}`);
  }
  for (const field of ["name", "description", "image"]) {
    if (typeof manifest[field] !== "string" || !manifest[field].trim()) {
      errors.push(`Missing required non-empty string field: ${field}`);
    }
  }
  if (!Array.isArray(manifest.services) || manifest.services.length === 0) {
    errors.push("services must be a non-empty array");
  } else {
    manifest.services.forEach((svc, idx) => {
      if (!svc || typeof svc.name !== "string" || typeof svc.endpoint !== "string") {
        errors.push(`services[${idx}] must have string name and endpoint`);
      }
    });
  }
  if (!Array.isArray(manifest.registrations) || manifest.registrations.length === 0) {
    errors.push("registrations must be a non-empty array");
  } else {
    manifest.registrations.forEach((reg, idx) => {
      if (typeof reg?.agentId !== "number" || reg.agentId < 0) {
        errors.push(`registrations[${idx}].agentId must be a non-negative integer`);
      }
      if (reg.agentId === 0) {
        warnings.push(`registrations[${idx}].agentId is 0 (pending on-chain ERC-8004 mint transaction)`);
      }
      const parts = String(reg?.agentRegistry ?? "").split(":");
      if (parts.length !== 3 || parts[0] !== "eip155" || !/^\d+$/.test(parts[1]) || !isValidAddress(parts[2])) {
        errors.push(`registrations[${idx}].agentRegistry must follow eip155:<chainId>:<address>`);
      }
    });
  }
  if (manifest.x402Support !== true) {
    warnings.push("x402Support is not true");
  }
  return { valid: errors.length === 0, errors, warnings };
}
