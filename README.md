# NovaCorridor — Celo Mainnet Autonomous Stablecoin Payroll, Textile FX & Altana Agent

**NovaCorridor (v2.1)** is an autonomous cross-border stablecoin payroll, live Textile FX routing, counterparty risk preflight, Altana session-key policy guard, and ERC-8021/ERC-8004 settlement agent built on **Celo Mainnet (`eip155:42220`)** for the Loops House **"Agents Open for Business"** hackathon.

- **Live Web App & Payroll Simulator**: https://z121245017-ai.github.io/celo-corridor-agent/
- **ERC-8004 Agent Card (v2.1)**: https://z121245017-ai.github.io/celo-corridor-agent/.well-known/agent-card.json
- **Live Cloud Run x402 API**: https://novacraft-x402-api-981337528602.us-central1.run.app
- **Payout / x402 PayTo Wallet (Celo Mainnet)**: `0x445F7447532d3e9300194E289C7C023A5f3CFc9E`
- **ERC-8021 Attribution Tag**: `celo_649f522e1955` (Loops House `Agents Open for Business` enrolled builder tag; co-attribution compatible with `altana,celo_649f522e1955`)
- **Live ERC-8004 On-Chain Agent ID**: `#10155` on `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` ([CeloScan TX `0xa918…7a42`](https://celoscan.io/tx/0xa918b0042a06e857e03dfe5acabb499b282f4de6e7d69ac94247049ea1a87a42), Block `83864504`, owner `0xEcA8Ac4BE10da6977f19Dc7D85Bb5951914B97B5`, carrying ERC-8021 suffix `celo_649f522e1955`)

---

## Real Job Solved: Weekly Multi-Currency Contractor Payroll Under Non-Custodial Guardrails

A distributed product studio holds operating treasury in `USD₮` on Celo Mainnet and pays contractors across Nigeria (`cNGN`), Argentina (`wARS` + Ripio off-ramp), Brazil (`wBRL` + Ripio off-ramp), and Indonesia (`IDRX`). Instead of losing `~3.8%` FX markup + `$25`/wire to legacy correspondent banks—or handing an AI agent an unconstrained private key—NovaCorridor runs every payout through four deterministic checks:

1. **Live Textile FX Liquidity, `USDC_NGN` & Off-Hours Fallback Routing (`docs/lib/textile-fx.mjs`)**: Polls public `https://api.textilecredit.com/tickers` (no API key required) to fetch real `bid`/`ask` rates net of fees and 24h corridor volume (`USDT_NGN`, `USDC_NGN`, `USDT_WARS`, `USDT_WBRL`, `USDT_IDR`, `USDT_MXN`, `USDT_COP`), distinguishing `FILLABLE_NOW` corridors from `INDICATIVE_ONLY` weekend/off-hours pairs (automatically emitting 24/7 Mento `BRLm` or next-RFQ-window fallback rail recommendations), generating Textile FX v2 RFQ envelopes (`includeAttribution: false` so our ERC-8021 tag attaches cleanly), and outputting Ripio fiat off-ramp handoff links (`https://ramp.ripio.com/?country=...&chain=42220...`) for LatAm wFIAT payouts.
2. **Altana Smart Agentic Wallet Session Guard & Tamper-Evident Audit Receipts (`docs/lib/corridor-engine.mjs`)**: Evaluates single and sequential batch payouts against `@altananetwork/sdk`-aligned Celo Mainnet KeyStore rules (`KeyStore 0x83b30935…27c`, `KeyStoreController 0x47bA5fc2…1D6`, relay fee abstraction in `USD₮`/`USDC`/`CELO`/`USA₮`/`EURm`)—enforcing cumulative period spend caps, strict contract allowlists, session expiry, and instant 1-transaction `SESSION_REVOKED` kill-switch simulation. Every batch plan emits a deterministic **SHA-256 `auditDigest`** verifiable offline via `node src/cli.mjs verify-receipt <file>`.
3. **Counterparty & Token Risk Preflight + x402 Gate (`docs/lib/risk-preflight.mjs`)**: Combines Celo Mainnet `eth_getCode`, `api.x402.celo.org/supported` 10-asset facilitator verification, DexScreener Celo DEX liquidity, and our live Cloud Run x402 v2 HTTP `402 PAYMENT-REQUIRED` endpoint.
4. **ERC-8021 Wire Attribution & ERC-8004 Identity (`docs/lib/erc8021.mjs`, `docs/lib/erc8004.mjs`)**: Appends Schema 0 attribution suffixes (`0x80218021802180218021802180218021`) matching `@celo/attribution-tags` and `ox/erc8021`, and publishes a validated Registration v1 manifest synced via `npm run build`.

---

## Architecture

```mermaid
flowchart LR
  Treasury["Studio Treasury Owner"] -->|Altana grantSession / revokeSession| Guard["Altana Session Guard<br/>KeyStore 0x83b3...27c<br/>(Cap · Allowlist · Expiry · Revoke)"]
  Guard --> Engine["NovaCorridor Batch & FX Engine<br/>(Textile FX + Mento + Ripio Ramp)"]
  Engine -->|Live Tickers & Liquidity| Textile["api.textilecredit.com/tickers<br/>& LimitOrderReactor 0xa9AA...5b3"]
  Engine -->|Live Chain Telemetry| RPC["Celo Mainnet RPC<br/>forno.celo.org (42220)"]
  Engine -->|Pre-Trade Safety| Risk["Counterparty Preflight<br/>Bytecode + DexScreener + x402"]
  Engine -->|Schema 0 Suffix| Tag["ERC-8021 Encoder<br/>celo_649f522e1955"]
  Tag --> Payout["Tagged Calldata + Audit Receipt"]
  Identity["ERC-8004 Agent #10155<br/>0x8004A169...a432"] --> Engine
```

## Verified Celo Mainnet Contracts

All contract addresses, symbols, decimals, and runtime bytecodes were verified live against `https://forno.celo.org`:

| Protocol / Asset | Address | Decimals / Size | Rail |
| :--- | :--- | :---: | :--- |
| ERC-8004 IdentityRegistry (`AGENT`) | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | Agent `#10155` | Agent Identity |
| Textile `LimitOrderReactor` | `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3` | `6,888 B` | Textile FX RFQ |
| Altana `KeyStore` (Celo Mainnet) | `0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c` | `8,756 B` | Altana Permissions |
| Altana `KeyStoreController` (Celo) | `0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6` | `3,609 B` | Altana Sessions |
| Mento `Broker` Proxy | `0x777A8255cA72412f0d706dc03C9D1987306B4CaD` | Deployed | Mento FX |
| `USDC` / `USD₮` / `USA₮` | `0xcebA…18C` / `0x4806…D5e` / `0xD2ab…771` | `6` | Textile FX / x402 / Altana Fee |
| `cNGN` | `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f` | `6` | Textile FX (`USDT_NGN`) / x402 |
| `IDRX` | `0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22` | `2` | Textile FX (`USDT_IDR`) |
| `wBRL` / `wARS` / `wMXN` / `wCOP` | `0xD76f…0e0` / `0x0DC4…90D` / `0x337E…d34` / `0x8a1D…D76` | `18` | Textile FX + Ripio Ramp / x402 |
| `KESm`, `EURm`, `BRLm`, `PHPm`, `USDm` | Mento v2 stablecoins | `18` | Mento Broker |

## Build, Offline Tests & CLI (Zero External Dependencies)

Requires only **Node.js >= 20**. Both `npm run build` and `npm test` run **100% offline with zero network calls or secrets** (ideal for CI and sandboxed reviewers); live Celo/Textile/x402 checks live under `npm run test:live`.

```bash
# 1. Deterministic offline build (syntax-checks all ESM modules, syncs & validates ERC-8004 manifests, emits dist/build-manifest.json)
npm run build

# 2. 100% offline unit + mocked RPC/Textile/x402/adversarial/CLI test suite (27 tests, ~200ms)
npm test

# 3. Optional live Celo Mainnet + Textile FX + x402 integration suite (requires network)
npm run test:live

# 4. Run multi-corridor contractor payroll simulation offline (supports --revoked, --expired, --rogue)
node src/cli.mjs payroll 1000 --offline

# 5. Verify a downloaded tamper-evident SHA-256 payroll audit receipt offline
node src/cli.mjs verify-receipt novacorridor-payroll-audit-receipt.json

# 5. Live Textile FX Celo corridor tickers & 24h liquidity
node src/cli.mjs tickers

# 6. Single corridor quote with live Textile FX bid, Ripio ramp URL & ERC-8021 calldata
node src/cli.mjs quote USD₮ wARS 280

# 7. Print @altananetwork/sdk Celo Mainnet grantSession() policy manifest
node src/cli.mjs altana-policy 1000 week USD₮

# 8. Live counterparty risk preflight & Cloud Run HTTP 402 probe
node src/cli.mjs preflight 0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e
```

## Track Scope & Judge Verification Map

- **Eligible Tracks**: **Stablecoin Corridors (Textile FX)** and **Altana Smart Agentic Wallets**.
- **Excluded**: **Self Agent ID** (requires passport NFC KYC).

| Evaluation Requirement | Exact Evidence & Verification Command |
| :--- | :--- |
| **Offline Build & Zero-Network Tests (`npm run build && npm test`)** | `scripts/build.mjs` + `27/27` zero-network unit/mocked-RPC/adversarial/CLI tests in `test/*.test.mjs` (`npm run test:live` for optional live Celo/Textile/x402 check) |
| **Celo Mainnet ERC-8004 Identity (`#10155`)** | Live TX [`0xa918…7a42`](https://celoscan.io/tx/0xa918b0042a06e857e03dfe5acabb499b282f4de6e7d69ac94247049ea1a87a42) (Block `83864504`) + [`agent-card.json`](https://z121245017-ai.github.io/celo-corridor-agent/.well-known/agent-card.json) |
| **ERC-8021 Builder Attribution (`celo_649f522e1955`)** | Wire-exact Schema 0 encoder/decoder in `docs/lib/erc8021.mjs` verified against `ox/erc8021` + live on-chain suffix in TX `0xa918…7a42` |
| **Track 1: Stablecoin Corridors (Textile FX)** | Live `api.textilecredit.com/tickers` feed, liquidity fillability check, Textile v2 RFQ builder (`includeAttribution: false`), Ripio Ramp URLs, and SWIFT savings in `docs/lib/textile-fx.mjs` & `docs/lib/corridor-engine.mjs` |
| **Track 2: Altana Smart Agentic Wallets** | Live-verified Celo KeyStore (`0x83b3…27c`) & Controller (`0x47bA…1D6`), `@altananetwork/sdk` `grantSession()` manifest builder, cumulative batch cap enforcement, and 1-tx `SESSION_REVOKED` kill switch |
| **x402 Preflight & Counterparty Safety** | Live Celo RPC `eth_getCode` + `api.x402.celo.org/supported` + DexScreener + Cloud Run HTTP `402 PAYMENT-REQUIRED` probe (`docs/lib/risk-preflight.mjs`) |
| **Open-Source License** | Canonical MIT [`LICENSE`](./LICENSE) |
