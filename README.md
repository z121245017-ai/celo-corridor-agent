# NovaCorridor — Celo Mainnet Autonomous FX Corridor & x402 Agent

**NovaCorridor** is a Zero-KYC autonomous FX corridor, counterparty risk preflight, Altana policy guard, and ERC-8021/ERC-8004 settlement agent built on **Celo Mainnet (`eip155:42220`)** for the Loops House **"Agents Open for Business"** hackathon.

- **Live Web App & Simulator**: https://z121245017-ai.github.io/celo-corridor-agent/
- **ERC-8004 Agent Card**: https://z121245017-ai.github.io/celo-corridor-agent/.well-known/agent-card.json
- **Live Cloud Run x402 API**: https://novacraft-x402-api-981337528602.us-central1.run.app
- **Payout Wallet (Celo Mainnet)**: `0x445F7447532d3e9300194E289C7C023A5f3CFc9E`
- **ERC-8021 Attribution Tag**: `celo_649f522e1955` (Loops House `Agents Open for Business` enrolled builder tag; `codeFromRepo` helper also included)
- **Live ERC-8004 On-Chain Agent ID**: `#10155` on `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` ([CeloScan TX `0xa918…7a42`](https://celoscan.io/tx/0xa918b0042a06e857e03dfe5acabb499b282f4de6e7d69ac94247049ea1a87a42), Block `83864504`, owner `0xEcA8Ac4BE10da6977f19Dc7D85Bb5951914B97B5`, ERC-8021 suffix `celo_649f522e1955`)

---

## Architecture

```mermaid
flowchart LR
  User["Principal / Treasury Owner"] -->|Altana Session Policy| Guard["Altana Policy Guard<br/>(Spend Cap · Allowlist · Expiry)"]
  Guard --> Engine["NovaCorridor FX Engine<br/>(Textile FX + Mento Routes)"]
  Engine -->|Live Chain Telemetry| RPC["Celo Mainnet RPC<br/>forno.celo.org (42220)"]
  Engine -->|Quote & Spread| Tag["ERC-8021 Suffix Encoder<br/>0x8021...8021"]
  Engine -->|Pre-Trade Safety| Risk["Counterparty Preflight<br/>Bytecode + DexScreener + x402"]
  Risk -->|HTTP 402 Gate| X402["NovaCraft Cloud Run x402<br/>& api.x402.celo.org"]
  Tag --> Payout["Tagged Settlement Calldata<br/>0x445F...FC9E"]
  Identity["ERC-8004 Registry<br/>0x8004A169...a432"] --> Engine
```

## Verified Celo Mainnet Contracts

All contract addresses, symbols, decimals, and bytecode were verified live against `https://forno.celo.org`:

| Protocol / Asset | Address | Decimals | Rail |
| :--- | :--- | :---: | :--- |
| ERC-8004 IdentityRegistry (`AGENT`) | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | — | Agent Identity |
| Textile `LimitOrderReactor` | `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3` | — | Textile FX RFQ |
| Mento `Broker` Proxy | `0x777A8255cA72412f0d706dc03C9D1987306B4CaD` | — | Mento FX |
| `USDC` | `0xcebA9300f2b948710d2653dD7B07f33A8B32118C` | 6 | x402 (`eip3009`) |
| `USD₮` (USDT) | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | 6 | Textile FX / x402 |
| `USA₮` (USAT) | `0xD2ab3C9A02DBBAB236BfEC45D1d755DF4267F771` | 6 | x402 (`eip3009`) |
| `cNGN` | `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f` | 6 | Textile FX / x402 |
| `IDRX` | `0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22` | 2 | Textile FX |
| `wBRL` | `0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0` | 18 | Textile FX / x402 |
| `wARS` | `0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D` | 18 | Textile FX / x402 |
| `wMXN` | `0x337E7456B420bD3481e7FA61fA9850343d610d34` | 18 | Textile FX / x402 |
| `wCOP` | `0x8a1D45e102e886510e891d2Ec656a708991e2D76` | 18 | Textile FX / x402 |
| `KESm` (`cKES`), `EURm` (`cEUR`), `BRLm` (`cREAL`), `PHPm` (`PUSO`), `USDm` (`cUSD`) | Mento v2 tokens | 18 | Mento Broker |

## Quickstart & CLI

Zero external npm dependencies required (Node.js >= 20):

```bash
# 1. Run full unit + live Celo RPC / x402 integration suite
npm test

# 2. Live Celo Mainnet RPC status
node src/cli.mjs status

# 3. Compute USD₮ -> cNGN corridor quote with Altana guard & ERC-8021 tagged calldata
node src/cli.mjs quote USD₮ cNGN 250

# 4. Run live counterparty & Cloud Run x402 preflight
node src/cli.mjs preflight 0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e

# 5. Validate ERC-8004 manifest
node src/cli.mjs validate-8004 docs/.well-known/agent-card.json
```

## Demo Walkthrough

1. Open the live dashboard (`docs/index.html` or GitHub Pages) to observe live Celo Mainnet block height, gas price, and `ERC-8004` Identity Registry `AGENT` symbol verification.
2. In **Corridor FX Simulator**, select `USD₮ -> cNGN` (`$250`), set an Altana session cap (`$500`), and inspect the live spread, atomic payout, Altana policy verdict, and ERC-8021 tagged calldata ending in `0x80218021802180218021802180218021`.
3. Lower the Altana cap below the trade size (`$100`) to confirm the session guard blocks execution cleanly before signing.
4. In **Risk Preflight & x402 Gate**, run a live check on `USD₮` (`0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e`) to inspect on-chain bytecode size, Celo `api.x402.celo.org/supported` status, DexScreener liquidity, and the live Cloud Run `HTTP 402 PAYMENT-REQUIRED` challenge.

## Track Scope & Zero-KYC Compliance

- **Eligible**: **Stablecoin Corridors (Textile FX)** and **Altana Smart Agentic Wallets**.
- **Excluded**: **Self Agent ID** (requires passport NFC KYC).

## Judge Verification Map

| Evaluation Requirement | Exact Evidence & Verification Command |
| :--- | :--- |
| **Celo Mainnet ERC-8004 Identity (`#10155`)** | Live TX [`0xa918…7a42`](https://celoscan.io/tx/0xa918b0042a06e857e03dfe5acabb499b282f4de6e7d69ac94247049ea1a87a42) on `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` + hosted [`agent-card.json`](https://z121245017-ai.github.io/celo-corridor-agent/.well-known/agent-card.json) (`node src/cli.mjs validate-8004 docs/.well-known/agent-card.json`) |
| **ERC-8021 Builder Attribution (`celo_649f522e1955`)** | Wire-exact Schema 0 encoder/decoder in `docs/lib/erc8021.mjs` verified against `ox/erc8021` vector + on-chain suffix in TX `0xa918…7a42` (`npm test`) |
| **Track 1: Stablecoin Corridors (Textile FX + Mento)** | All 6 Textile FX corridors (`USD₮ -> cNGN / IDRX / wBRL / wARS / wMXN / wCOP`) + Mento fallback in `docs/lib/corridor-engine.mjs` (`node src/cli.mjs quote USD₮ cNGN 250`) |
| **Track 2: Altana Smart Agentic Wallets** | Non-custodial spend-cap, allowlist, expiry, audit-reason codes & sequential batch cap guard (`evaluateAltanaSessionPolicy` / `evaluateAltanaBatchPolicy`) in `docs/lib/corridor-engine.mjs` (`npm test`) |
| **x402 Preflight & Counterparty Safety** | Live Celo RPC `eth_getCode` + `api.x402.celo.org/supported` + DexScreener + live Cloud Run HTTP `402 PAYMENT-REQUIRED` probe in `docs/lib/risk-preflight.mjs` (`node src/cli.mjs preflight 0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e`) |
| **Open-Source License** | Canonical MIT [`LICENSE`](./LICENSE) |
