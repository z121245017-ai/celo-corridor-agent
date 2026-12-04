/**
 * Celo Mainnet (eip155:42220) JSON-RPC client and verified on-chain registry.
 * Pure ESM (works identically in Node >= 18 and modern browsers).
 */

export const CELO_CHAIN_ID = 42220;
export const CELO_CAIP2 = "eip155:42220";
export const DEFAULT_CELO_RPC = "https://forno.celo.org";
export const DEFAULT_PAYOUT_WALLET = "0x445F7447532d3e9300194E289C7C023A5f3CFc9E";

/** Verified Celo Mainnet protocol contracts (live-checked via forno.celo.org). */
export const CELO_PROTOCOLS = {
  ERC8004_IDENTITY_REGISTRY: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  TEXTILE_LIMIT_ORDER_REACTOR: "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3",
  MENTO_BROKER_PROXY: "0x777A8255cA72412f0d706dc03C9D1987306B4CaD",
  ALTANA_KEYSTORE: "0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c",
  ALTANA_KEYSTORE_CONTROLLER: "0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6",
  X402_FACILITATOR_SIGNER: "0x0d74D5Cefd2e7F24E623330ebE3d8D4cB45fFB48",
  CELO_NATIVE_ERC20: "0x471EcE3750Da237f93B8e339c536988b8978a438",
};

export const ALTANA_CELO_CONFIG = {
  chainId: CELO_CHAIN_ID,
  relayUrl: "https://relay.altana.network",
  explorerUrl: "https://explorer.altana.network",
  keyStore: CELO_PROTOCOLS.ALTANA_KEYSTORE,
  keyStoreController: CELO_PROTOCOLS.ALTANA_KEYSTORE_CONTROLLER,
  feeCurrencies: ["CELO", "USDC", "USD₮", "USA₮", "EURm"],
};

export const LIVE_AGENT_PROOF = {
  agentId: 10155,
  chainId: CELO_CHAIN_ID,
  registry: CELO_PROTOCOLS.ERC8004_IDENTITY_REGISTRY,
  agentWallet: "0xEcA8Ac4BE10da6977f19Dc7D85Bb5951914B97B5",
  payoutWallet: DEFAULT_PAYOUT_WALLET,
  builderTag: "celo_649f522e1955",
  mintTxHash: "0xa918b0042a06e857e03dfe5acabb499b282f4de6e7d69ac94247049ea1a87a42",
  mintBlock: 83864504,
};

/**
 * Verified Celo Mainnet token addresses, symbols, and decimals.
 * Every token address and decimal count was verified against forno.celo.org.
 */
export const CELO_TOKENS = {
  USDC: {
    symbol: "USDC",
    name: "USD Coin",
    currency: "USD",
    address: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
    decimals: 6,
    rail: "x402 / Circle",
    transferMethod: "eip3009",
  },
  "USD₮": {
    symbol: "USD₮",
    aliases: ["USDT"],
    name: "Tether USD",
    currency: "USD",
    address: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
    decimals: 6,
    rail: "Textile FX / x402",
    transferMethod: "eip3009",
  },
  "USA₮": {
    symbol: "USA₮",
    aliases: ["USAT"],
    name: "Tether America USD",
    currency: "USD",
    address: "0xD2ab3C9A02DBBAB236BfEC45D1d755DF4267F771",
    decimals: 6,
    rail: "x402 / Tether",
    transferMethod: "eip3009",
  },
  USDm: {
    symbol: "USDm",
    aliases: ["cUSD"],
    name: "Mento Dollar (cUSD)",
    currency: "USD",
    address: "0x765DE816845861e75A25fCA122bb6898B8B1282a",
    decimals: 18,
    rail: "Mento",
    transferMethod: "erc20",
  },
  cNGN: {
    symbol: "cNGN",
    name: "Compliant Nigerian Naira",
    currency: "NGN",
    address: "0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f",
    decimals: 6,
    rail: "Textile FX / x402",
    transferMethod: "permit2",
  },
  IDRX: {
    symbol: "IDRX",
    name: "Indonesian Rupiah Token",
    currency: "IDR",
    address: "0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22",
    decimals: 2,
    rail: "Textile FX",
    transferMethod: "erc20",
  },
  wBRL: {
    symbol: "wBRL",
    name: "Ripio Real Brasileiro",
    currency: "BRL",
    address: "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0",
    decimals: 18,
    rail: "Textile FX / x402",
    transferMethod: "permit2",
  },
  wARS: {
    symbol: "wARS",
    name: "Ripio Peso Argentino",
    currency: "ARS",
    address: "0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D",
    decimals: 18,
    rail: "Textile FX / x402",
    transferMethod: "permit2",
  },
  wMXN: {
    symbol: "wMXN",
    name: "Ripio Peso Mexicano",
    currency: "MXN",
    address: "0x337E7456B420bD3481e7FA61fA9850343d610d34",
    decimals: 18,
    rail: "Textile FX / x402",
    transferMethod: "permit2",
  },
  wCOP: {
    symbol: "wCOP",
    name: "Ripio Peso Colombiano",
    currency: "COP",
    address: "0x8a1D45e102e886510e891d2Ec656a708991e2D76",
    decimals: 18,
    rail: "Textile FX / x402",
    transferMethod: "permit2",
  },
  KESm: {
    symbol: "KESm",
    aliases: ["cKES"],
    name: "Mento Kenyan Shilling (cKES)",
    currency: "KES",
    address: "0x456a3D042C0DbD3db53D5489e98dFb038553B0d0",
    decimals: 18,
    rail: "Mento",
    transferMethod: "erc20",
  },
  EURm: {
    symbol: "EURm",
    aliases: ["cEUR"],
    name: "Mento Euro (cEUR)",
    currency: "EUR",
    address: "0xD8763CBa276a3738E6DE85b4b3bF5FDed6D6cA73",
    decimals: 18,
    rail: "Mento",
    transferMethod: "erc20",
  },
  BRLm: {
    symbol: "BRLm",
    aliases: ["cREAL"],
    name: "Mento Brazilian Real (cREAL)",
    currency: "BRL",
    address: "0xe8537a3d056DA446677B9E9d6c5dB704EaAb4787",
    decimals: 18,
    rail: "Mento",
    transferMethod: "erc20",
  },
  PHPm: {
    symbol: "PHPm",
    aliases: ["PUSO"],
    name: "Mento Philippine Peso (PUSO)",
    currency: "PHP",
    address: "0x105d4A9306D2E55a71d2Eb95B81553AE1dC20d7B",
    decimals: 18,
    rail: "Mento",
    transferMethod: "erc20",
  },
};

export function resolveToken(symbolOrAddress) {
  if (!symbolOrAddress) return null;
  const q = String(symbolOrAddress).trim();
  if (CELO_TOKENS[q]) return CELO_TOKENS[q];
  const lower = q.toLowerCase();
  for (const token of Object.values(CELO_TOKENS)) {
    if (token.address.toLowerCase() === lower) return token;
    if (token.symbol.toLowerCase() === lower) return token;
    if (token.aliases?.some((a) => a.toLowerCase() === lower)) return token;
  }
  return null;
}

export function isValidAddress(addr) {
  return typeof addr === "string" && /^0x[0-9a-fA-F]{40}$/.test(addr);
}

export function decodeAbiString(hex) {
  if (!hex || hex === "0x" || hex.length < 130) return "";
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const lenHex = clean.slice(64, 128);
  const len = parseInt(lenHex, 16);
  if (!Number.isFinite(len) || len <= 0) return "";
  const dataHex = clean.slice(128, 128 + len * 2);
  const bytes = new Uint8Array(dataHex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(dataHex.slice(i * 2, i * 2 + 2), 16);
  }
  return new TextDecoder().decode(bytes);
}

export function decodeAbiUint(hex) {
  if (!hex || hex === "0x") return 0n;
  return BigInt(hex);
}

export function encodeErc20TransferCalldata(recipient, atomicAmount) {
  if (!isValidAddress(recipient)) {
    throw new Error(`Invalid recipient address: ${recipient}`);
  }
  const amt = BigInt(atomicAmount);
  if (amt < 0n) throw new Error("Amount must be non-negative");
  const selector = "a9059cbb"; // transfer(address,uint256)
  const addrWord = recipient.slice(2).toLowerCase().padStart(64, "0");
  const amtWord = amt.toString(16).padStart(64, "0");
  return `0x${selector}${addrWord}${amtWord}`;
}

export async function rpcBatch(calls, { rpcUrl = DEFAULT_CELO_RPC, timeoutMs = 20000, fetchImpl = fetch } = {}) {
  const payload = calls.map((c, i) => ({
    jsonrpc: "2.0",
    id: c.id ?? i + 1,
    method: c.method,
    params: c.params ?? [],
  }));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`Celo RPC HTTP ${res.status}`);
    }
    const json = await res.json();
    if (!Array.isArray(json)) {
      if (json.error) throw new Error(`RPC error: ${json.error.message}`);
      return [json];
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export async function getNetworkSnapshot(opts = {}) {
  const results = await rpcBatch(
    [
      { id: "chainId", method: "eth_chainId", params: [] },
      { id: "blockNumber", method: "eth_blockNumber", params: [] },
      { id: "gasPrice", method: "eth_gasPrice", params: [] },
      {
        id: "erc8004Symbol",
        method: "eth_call",
        params: [{ to: CELO_PROTOCOLS.ERC8004_IDENTITY_REGISTRY, data: "0x95d89b41" }, "latest"],
      },
      {
        id: "textileCode",
        method: "eth_getCode",
        params: [CELO_PROTOCOLS.TEXTILE_LIMIT_ORDER_REACTOR, "latest"],
      },
      {
        id: "mentoCode",
        method: "eth_getCode",
        params: [CELO_PROTOCOLS.MENTO_BROKER_PROXY, "latest"],
      },
      {
        id: "altanaKeystoreCode",
        method: "eth_getCode",
        params: [CELO_PROTOCOLS.ALTANA_KEYSTORE, "latest"],
      },
      {
        id: "altanaControllerCode",
        method: "eth_getCode",
        params: [CELO_PROTOCOLS.ALTANA_KEYSTORE_CONTROLLER, "latest"],
      },
    ],
    opts,
  );
  const byId = Object.fromEntries(results.map((r) => [r.id, r.result]));
  const chainId = parseInt(byId.chainId ?? "0x0", 16);
  const blockNumber = parseInt(byId.blockNumber ?? "0x0", 16);
  const gasPriceWei = BigInt(byId.gasPrice ?? "0x0");
  const gasPriceGwei = Number(gasPriceWei) / 1e9;
  const codeLen = (hex) => (hex && hex.length > 2 ? (hex.length - 2) / 2 : 0);
  return {
    rpcUrl: opts.rpcUrl ?? DEFAULT_CELO_RPC,
    chainId,
    caip2: `eip155:${chainId}`,
    blockNumber,
    gasPriceWei: gasPriceWei.toString(),
    gasPriceGwei: Number(gasPriceGwei.toFixed(4)),
    erc8004Registry: {
      address: CELO_PROTOCOLS.ERC8004_IDENTITY_REGISTRY,
      symbol: decodeAbiString(byId.erc8004Symbol),
    },
    textileReactorCodeBytes: codeLen(byId.textileCode),
    mentoBrokerCodeBytes: codeLen(byId.mentoCode),
    altanaKeystoreCodeBytes: codeLen(byId.altanaKeystoreCode),
    altanaControllerCodeBytes: codeLen(byId.altanaControllerCode),
    fetchedAt: new Date().toISOString(),
  };
}

export async function getTokenOnchainSnapshot(symbolOrAddress, holderAddress = null, opts = {}) {
  const known = resolveToken(symbolOrAddress);
  const address = known ? known.address : symbolOrAddress;
  if (!isValidAddress(address)) {
    throw new Error(`Invalid token or address: ${symbolOrAddress}`);
  }
  const calls = [
    { id: "code", method: "eth_getCode", params: [address, "latest"] },
    { id: "symbol", method: "eth_call", params: [{ to: address, data: "0x95d89b41" }, "latest"] },
    { id: "decimals", method: "eth_call", params: [{ to: address, data: "0x313ce567" }, "latest"] },
    { id: "totalSupply", method: "eth_call", params: [{ to: address, data: "0x18160ddd" }, "latest"] },
  ];
  if (holderAddress && isValidAddress(holderAddress)) {
    const padded = holderAddress.slice(2).toLowerCase().padStart(64, "0");
    calls.push({
      id: "balanceOf",
      method: "eth_call",
      params: [{ to: address, data: `0x70a08231${padded}` }, "latest"],
    });
  }
  const results = await rpcBatch(calls, opts);
  const byId = Object.fromEntries(results.map((r) => [r.id, r.result]));
  const codeHex = byId.code ?? "0x";
  const decimals = byId.decimals && byId.decimals !== "0x" ? Number(decodeAbiUint(byId.decimals)) : (known?.decimals ?? 18);
  const totalSupplyAtomic = decodeAbiUint(byId.totalSupply);
  const symbol = decodeAbiString(byId.symbol) || known?.symbol || "UNKNOWN";
  const balanceAtomic = byId.balanceOf ? decodeAbiUint(byId.balanceOf) : null;
  return {
    address,
    symbol,
    decimals,
    isContract: codeHex.length > 2,
    bytecodeBytes: Math.max(0, (codeHex.length - 2) / 2),
    totalSupplyAtomic: totalSupplyAtomic.toString(),
    holderBalanceAtomic: balanceAtomic !== null ? balanceAtomic.toString() : null,
    rail: known?.rail ?? "Custom ERC-20",
  };
}
