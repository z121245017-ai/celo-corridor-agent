/**
 * ERC-8021 Transaction Attribution Suffix Encoder & Decoder.
 * Wire-compatible with @celo/attribution-tags and ox/erc8021 Schema 0:
 *   [txCalldata][codesBytes][codesLength (1 byte)][schemaId (1 byte = 0x00)][ercMarker (16 bytes)]
 * Magic marker: 0x80218021802180218021802180218021
 */

export const ERC_8021_MARKER_HEX = "80218021802180218021802180218021";
export const ERC_8021_MARKER = `0x${ERC_8021_MARKER_HEX}`;
export const ERC_8021_SCHEMA_0 = 0x00;
export const CELO_CODE_RE = /^[a-z0-9_]{1,32}$/;

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** Synchronous pure-JS SHA-256 returning lowercase hex string (browser + Node safe). */
export function sha256Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ ((~e) & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((n) => n.toString(16).padStart(8, "0")).join("");
}

/** Deterministic tag derivation matching @celo/attribution-tags codeFromHostname. */
export function codeFromHostname(hostname) {
  if (typeof hostname !== "string" || !hostname.trim()) {
    throw new Error("codeFromHostname: hostname is required");
  }
  let normalized = hostname.trim().toLowerCase();
  if (normalized.startsWith("www.")) normalized = normalized.slice(4);
  if (!/^[a-z0-9.-]+$/.test(normalized)) {
    throw new Error(`codeFromHostname: invalid hostname ${JSON.stringify(hostname)}`);
  }
  return `celo_${sha256Hex(normalized).slice(0, 12)}`;
}

/** Deterministic tag derivation matching @celo/attribution-tags codeFromRepo. */
export function codeFromRepo(repo) {
  if (typeof repo !== "string" || !repo.trim()) {
    throw new Error("codeFromRepo: repo is required");
  }
  let slug = repo.trim();
  const m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)/i.exec(slug);
  if (m) slug = `${m[1]}/${m[2].replace(/\.git$/i, "")}`;
  slug = slug.toLowerCase();
  if (!/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/.test(slug)) {
    throw new Error(`codeFromRepo: invalid repo slug ${JSON.stringify(repo)}`);
  }
  return `celo_${sha256Hex(slug).slice(0, 12)}`;
}

export function normalizeCodes(input) {
  const arr = typeof input === "string" ? [input] : Array.isArray(input) ? [...input] : [];
  if (arr.length === 0) throw new Error("toDataSuffix: at least one code is required");
  for (const c of arr) {
    if (typeof c !== "string" || !CELO_CODE_RE.test(c)) {
      throw new Error(`toDataSuffix: invalid code ${JSON.stringify(c)} (must match /^[a-z0-9_]{1,32}$/)`);
    }
  }
  const joined = arr.join(",");
  const byteLen = new TextEncoder().encode(joined).length;
  if (byteLen > 255) {
    throw new Error(`toDataSuffix: combined codes exceed 255 bytes (${byteLen})`);
  }
  return { codes: arr, joined, byteLen };
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Encodes Schema 0 ERC-8021 data suffix (`0x` + codes + len + 0x00 + 16B marker). */
export function toDataSuffix(codeOrCodes) {
  const { joined, byteLen } = normalizeCodes(codeOrCodes);
  const codesHex = bytesToHex(new TextEncoder().encode(joined));
  const lenHex = byteLen.toString(16).padStart(2, "0");
  const schemaHex = ERC_8021_SCHEMA_0.toString(16).padStart(2, "0");
  return `0x${codesHex}${lenHex}${schemaHex}${ERC_8021_MARKER_HEX}`;
}

/** Decodes an ERC-8021 suffix from full transaction calldata or standalone suffix hex. */
export function fromDataSuffix(calldataHex) {
  if (typeof calldataHex !== "string") return null;
  const clean = (calldataHex.startsWith("0x") ? calldataHex.slice(2) : calldataHex).toLowerCase();
  // Minimum suffix = 1B code + 1B len + 1B schema + 16B marker = 19 bytes = 38 hex chars
  if (clean.length < 38 || clean.length % 2 !== 0) return null;
  if (!clean.endsWith(ERC_8021_MARKER_HEX)) return null;

  const markerStart = clean.length - 32;
  const schemaHex = clean.slice(markerStart - 2, markerStart);
  const schemaId = parseInt(schemaHex, 16);
  if (schemaId !== ERC_8021_SCHEMA_0) {
    return { schemaId, codes: [], rawSuffix: `0x${clean.slice(markerStart - 2)}`, supported: false };
  }

  const lenHex = clean.slice(markerStart - 4, markerStart - 2);
  const codesLength = parseInt(lenHex, 16);
  const codesStart = markerStart - 4 - codesLength * 2;
  if (codesLength <= 0 || codesStart < 0) return null;

  const codesHex = clean.slice(codesStart, markerStart - 4);
  const codesStr = new TextDecoder().decode(hexToBytes(codesHex));
  const codes = codesStr.split(",").filter(Boolean);
  if (codes.length === 0 || codes.some((c) => !CELO_CODE_RE.test(c))) {
    return null;
  }

  const suffixHex = `0x${clean.slice(codesStart)}`;
  const baseCalldata = `0x${clean.slice(0, codesStart)}`;
  return {
    schemaId,
    codes,
    codesString: codesStr,
    codesLength,
    marker: ERC_8021_MARKER,
    suffixHex,
    baseCalldata,
    supported: true,
  };
}

/** Appends (or merges) ERC-8021 attribution codes onto transaction calldata. */
export function appendDataSuffix(calldataHex, codeOrCodes) {
  const base = !calldataHex || calldataHex === "0x" ? "0x" : calldataHex;
  if (!/^0x([0-9a-fA-F]{2})*$/.test(base)) {
    throw new Error("appendDataSuffix: calldataHex must be even-length 0x hex");
  }
  const existing = fromDataSuffix(base);
  const newCodes = normalizeCodes(codeOrCodes).codes;
  if (existing && existing.supported) {
    const merged = [...new Set([...existing.codes, ...newCodes])];
    return `${existing.baseCalldata}${toDataSuffix(merged).slice(2)}`;
  }
  return `${base}${toDataSuffix(newCodes).slice(2)}`;
}
