# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```shell
# Run all tests
npx hardhat test

# Run only Solidity (Foundry-style) tests
npx hardhat test solidity

# Run only Node.js integration tests
npx hardhat test nodejs

# Deploy to local chain
npx hardhat ignition deploy ignition/modules/deFi/DSCEngine.ts

# Deploy to Sepolia
npx hardhat ignition deploy --network sepolia ignition/modules/deFi/DSCEngine.ts
```

To run a single test file, pass its path:
```shell
npx hardhat test nodejs test/dscEngine/depositCollateral_mintDSC.ts
```

Config variables (`ALCHEMY_ETHEREUM_SEPOLIA`, `MAIN_DEPLOYER_PRIVATE_KEY`) are set via:
```shell
npx hardhat keystore set <VAR_NAME>
```

## Architecture

**Stack:** Hardhat 3 Beta, Solidity 0.8.28, TypeScript ESM (`"type": "module"`), viem, Node.js native `node:test` runner, Hardhat Ignition for deployments.

### Contract domains

- **`contracts/deFi/`** — Core DeFi protocol: `DSCEngine.sol` (over-collateralized lending engine, 150% collateral ratio) and `Stablecoin.sol` (ERC20, owned by DSCEngine). Chainlink price feeds for collateral valuation. Mock contracts in `contracts/deFi/mocks/` used only in tests.
- **`contracts/claimNFT/`** — Whitelist-based NFT claiming system: `WhiteListFactory.sol` orchestrates `UsersDB.sol` (user registry) and `NFTOnChain.sol`, using Merkle proofs for eligibility.
- **`contracts/crossChain/`** — Chainlink CCIP cross-chain NFT minting: `ArbitrumSepoliaSourceMinter.sol` sends messages to `OptimismSepoliaDestinyMinter.sol` which mints NFTs.
- **`contracts/accountAbstraction/`** — ERC-4337 (`@account-abstraction/contracts` v0.8): `CustomPaymaster.sol` sponsors gas for registered smart accounts calling one function on one contract. `mocks/MockEntryPoint.sol` and `mocks/MockSimpleAccountFactory.sol` only wrap the npm contracts so Hardhat generates artifacts for them.
- **`contracts/Utils.sol`** — Shared Solidity utilities.

### DSCEngine key mechanics

- 150% minimum collateral ratio (`MIN_COLLATERAL_RATIO = 150`)
- Health factor uses `1e18` as the threshold; below it, position is liquidatable
- Liquidator receives 120% of debt value in collateral (`LIQUIDATION_MULTIPLIER = 120`)
- Chainlink feeds have 8 decimals (`FEED_PRECISION = 1e8`); collateral tokens use 18 decimals

### CustomPaymaster key mechanics

- Extends `BasePaymaster` (Ownable2Step), so the owner is the deployer. The owner is also the member registrar: `registerAccount` is `onlyOwner`.
- `registerAccount` enforces `i_maxSponsoredUsers`. Accounts can be registered before deployment (counterfactual address).
- `_validatePaymasterUserOp` first requires `callData[:4] == BaseAccount.execute.selector` (else `NotAnExecuteCall`), then decodes `callData[4:]` as `execute(target, value, data)` and checks, in order: target == `i_sponsoredContract`, value == 0, selector == `i_sponsoredFunctionSelector`, sender registered, sender under `i_maxSponsoredCallsPerUser`. It returns `abi.encode(sender)` as context.
- `_postOp` must be overridden (the default reverts when a context is returned); it increments the sender's call count.
- The optimizer is enabled in `hardhat.config.ts` because the EntryPoint is over 24KB without it; deploying it unoptimized reverts with no reason.

### Testing pattern

Tests use `node:test` + `networkHelpers.loadFixture()` for state isolation.

- **dscEngine:** each test file imports `deployDSCEngine` from `test/dscEngine/utils.ts`, which deploys via Ignition with mock collateral and a mock Chainlink aggregator.
- **accountAbstraction:**
  - `test/accountAbstraction/fixtures.ts` opens the single `network.connect()` shared by the fixture and the tests, deploys `Counter` and the mocks module, then passes the mock EntryPoint address, Counter's address and the `incBy(uint256)` selector as the `_entryPoint`, `_sponsoredContract` and `_sponsoredFunctionSelector` parameters of `CustomPaymasterModule`.
  - Roles from `getWalletClients()`: `deployer` (owner, funds the paymaster via EntryPoint `depositTo`), `bundler` (calls `handleOps`), `userA`/`userB`/`userC`.
  - `userOperationHelpers.ts` builds and signs (EIP-712) `PackedUserOperation`s.
  - Call `loadFixture` inside each `it`, not at `describe` level (HHE10901).
  - A paymaster rejection surfaces as EntryPoint `FailedOpWithRevert` ("AA33 reverted"), so tests check it with `assert.rejects`, not custom-error assertions.
  - The paymaster must be funded before `handleOps`, or the EntryPoint fails with AA31 before running the paymaster's checks.
- Keep tests simple: `assert.equal` / `assert.notEqual` / `assert.rejects`; no `WithArgs` assertions; no abbreviations (`userOperation`, `userSmartAccount`).

### Deployment modules

Ignition modules in `ignition/modules/` mirror the contract domains. `utils/dscEngine.ts` holds per-chain constructor inputs keyed by `CHAINID` enum from `utils/utils.ts`. For tests, the module accepts `_collateralList` and `_priceFeedAddressList` as parameters (overriding the hardcoded Hardhat defaults).

`ignition/modules/accountAbstraction/customPaymaster.ts` deploys `CustomPaymaster` with 2 users and 3 calls per user. `_entryPoint`, `_sponsoredContract` and `_sponsoredFunctionSelector` are required parameters with no default (the selector belongs to the sponsored contract). `ignition/modules/accountAbstraction/mocks.ts` deploys `MockEntryPoint` and `MockSimpleAccountFactory` for local use and tests; a live network passes the canonical EntryPoint instead.
