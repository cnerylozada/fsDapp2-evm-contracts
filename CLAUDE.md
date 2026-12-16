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

### Domain structure

Each folder in `contracts/` is a domain (one topic with its own features). A domain is spread over three mirrored folders:

- `contracts/<domain>/`: contracts. Test-only mocks sit beside them (`Mock*.sol`) or in `mocks/`.
- `ignition/modules/<domain>/`: Ignition modules.
- `test/<domain>/`: `node:test` tests plus a fixture file. Exception: `deFi` tests are in `test/dscEngine/`.

`README.md` documents every domain with the same sections: **Purpose, Contracts, Features, Rules, Ignition modules, Tests, Notes**. Each domain below uses the same headings: **Contracts, Key mechanics, Deployment, Tests**. When a domain's contracts, modules or tests change, update both its README section and its section here. A new domain gets a section in each file with those headings.

Files directly in `contracts/` are shared or samples: `Utils.sol` (Merkle checks and on-chain token URI, used by `claimNFT` and `crossChain`), `Counter.sol` (sponsored contract in the paymaster tests), `Lock.sol`, `Staking.sol`.

### `deFi`: over-collateralized stablecoin

- **Contracts:** `DSCEngine.sol` (collateral, mint/burn, liquidations) and `Stablecoin.sol` (ERC20, owned by DSCEngine). Test mocks in `contracts/deFi/mocks/`: `MockCollateral`, `MockV3AggregatorWrapper`.
- **Key mechanics:**
  - 150% minimum collateral ratio (`MIN_COLLATERAL_RATIO = 150`).
  - Health factor uses `1e18` as the threshold; below it, the position is liquidatable.
  - Liquidator receives 120% of debt value in collateral (`LIQUIDATION_MULTIPLIER = 120`), and the liquidation must improve the borrower's health factor.
  - Chainlink feeds have 8 decimals (`FEED_PRECISION = 1e8`); collateral tokens use 18 decimals.
- **Deployment:** `ignition/modules/deFi/DSCEngine.ts`. `utils/dscEngine.ts` holds per-chain constructor inputs keyed by the `CHAINID` enum from `utils/utils.ts`. For tests, the module accepts `_collateralList` and `_priceFeedAddressList` as parameters (overriding the hardcoded Hardhat defaults). Mock modules are in `ignition/modules/deFi/mocks/`.
- **Tests:** each test file imports `deployDSCEngine` from `test/dscEngine/utils.ts`, which deploys via Ignition with mock collateral and a mock Chainlink aggregator.

### `accountAbstraction`: ERC-4337 paymaster and farm records

- **Contracts:** `CustomPaymaster.sol` (`@account-abstraction/contracts` v0.7, EntryPoint v0.7, because thirdweb smart wallets only support v0.6 and v0.7) sponsors gas for registered smart accounts calling one function on one contract. `FarmRecords.sol` stores a hash per `[msg.sender][recordId]` for off-chain data. `mocks/MockEntryPoint.sol` and `mocks/MockSimpleAccountFactory.sol` only wrap the npm contracts so Hardhat generates artifacts for them.
- **Key mechanics:**
  - Extends `BasePaymaster` (Ownable2Step), so the owner is the deployer. The owner is also the member registrar: `registerAccount` is `onlyOwner`.
  - `registerAccount` enforces `i_maxSponsoredUsers`. Accounts can be registered before deployment (counterfactual address).
  - `_validatePaymasterUserOp` first requires `callData[:4] == EXECUTE_SELECTOR` (`execute(address,uint256,bytes)`, defined in the paymaster because v0.7 `BaseAccount` has no `execute`) (else `NotAnExecuteCall`), then decodes `callData[4:]` as `execute(target, value, data)` and checks, in order: target == `i_sponsoredContract`, value == 0, selector == `i_sponsoredFunctionSelector`, sender registered, sender under `i_maxSponsoredCallsPerUser`. It returns `abi.encode(sender)` as context.
  - `_postOp` must be overridden (the default reverts when a context is returned); it increments the sender's call count.
  - `FarmRecords.record` is write-once per `[msg.sender][recordId]` (`AlreadyRecorded`), rejects a zero hash (`EmptyHash`) and emits `Recorded`; `records` is private. Views: `verifyRecord(user, recordId, hash)` is true only for an existing record with that hash, `getRecord(user, recordId)` returns the `Record`, `isRecorded(user, recordId)` says whether it exists. No access gate: anyone can write under their own address. Behind the paymaster, `msg.sender` is the smart account. The hash is `keccak256(stringToBytes(json))` over the exact JSON string.
  - The optimizer is enabled in `hardhat.config.ts` because the EntryPoint is over 24KB without it; deploying it unoptimized reverts with no reason.
- **Deployment:** `ignition/modules/accountAbstraction/customPaymaster.ts` deploys `CustomPaymaster`. `_entryPoint`, `_sponsoredContract`, `_sponsoredFunctionSelector`, `_maxSponsoredUser` and `_maxSponsoredCallsPerUser` are required parameters with no default (the selector belongs to the sponsored contract). `farmRecords.ts` deploys `FarmRecords` (no parameters). `ignition/modules/accountAbstraction/mocks.ts` (`AAMocksModule`) deploys `MockEntryPoint` and `MockSimpleAccountFactory` for local use and tests; a live network passes the canonical EntryPoint v0.7 (`0x0000000071727De22E5E9d8BAf0edAc6f37da032`) instead. Live parameters are in `ignition/parameters.json` (keyed by module ID), passed with `--parameters ignition/parameters.json --deployment-id <id> --verify`. The parameters are immutable; changing them needs a new paymaster under a new `--deployment-id` (reusing an ID with new parameters fails reconciliation). Before each deploy, bump the `// Version N` comment above the contract in `CustomPaymaster.sol` / `FarmRecords.sol` so the bytecode and Etherscan verification are unique. After deploying: EntryPoint `depositTo(paymaster)`, `addStake`, `registerAccount`.
- **Tests:**
  - `test/accountAbstraction/fixtures.ts` opens the single `network.connect()` shared by the fixture and the tests, deploys `Counter` and the mocks module, then passes the mock EntryPoint address, Counter's address and the `incBy(uint256)` selector as the `_entryPoint`, `_sponsoredContract` and `_sponsoredFunctionSelector` parameters of `CustomPaymasterModule`, plus limits of 2 users and 3 calls per user.
  - `test/accountAbstraction/farmRecords.ts` has its own `deployFarmRecords` and reuses the `network.connect()` objects (`viem`, `ignition`, `networkHelpers`) exported by `fixtures.ts`.
  - Roles from `getWalletClients()`: `deployer` (owner, funds the paymaster via EntryPoint `depositTo`), `bundler` (calls `handleOps`), `userA`/`userB`/`userC`.
  - `userOperationHelpers.ts` builds `PackedUserOperation`s and signs them the v0.7 way: hash from EntryPoint `getUserOpHash`, signed with `walletClient.signMessage({ message: { raw: hash } })` (`SimpleAccount` verifies an `eth_sign`-style signature).
  - A paymaster rejection surfaces as EntryPoint `FailedOpWithRevert` ("AA33 reverted"), so tests check it with `assert.rejects`, not custom-error assertions.
  - The paymaster must be funded before `handleOps`, or the EntryPoint fails with AA31 before running the paymaster's checks.

### `claimNFT`: whitelist NFT claiming

- **Contracts:** `WhiteListFactory.sol` deploys a `UsersDB.sol` (user registry), an `NFTOnChain.sol` (ERC-721 coupon) and an `OptimismSepoliaDestinyMinter` per whitelist, and records them.
- **Key mechanics:**
  - `claimNFT(proof, user)` checks a Merkle proof of `(walletAddress, chainId)` via `Utils.isUserInList`.
  - One NFT per wallet; failures revert with `NotAllowedToClaim`.
  - The token URI is generated on-chain by `Utils`.
  - Depends on `crossChain`: `WhiteListFactory` imports `OptimismSepoliaDestinyMinter`.
- **Deployment:** `ignition/modules/claimNFT/NFTOnchain.ts` (hardcoded 3-user list and Merkle root) and `whiteListFactory.ts`.
- **Tests:** none yet.

### `crossChain`: Chainlink CCIP NFT minting

- **Contracts:** `ArbitrumSepoliaSourceMinter.sol` sends CCIP messages to `OptimismSepoliaDestinyMinter.sol`, which calls `NFTOnChain.claimNFT`. `SourceMinterFactory.sol` deploys source minters.
- **Key mechanics:**
  - The source minter checks the Merkle proof before sending.
  - Fees are paid in LINK from the source minter's own balance.
  - Router, LINK token and chain selector are hardcoded for Arbitrum Sepolia → Optimism Sepolia, so these contracts do not work on the local Hardhat network.
- **Deployment:** `ignition/modules/crossChain/sourceMinter.ts` (hardcoded receiver and Merkle root), `sourceMinterFactory.ts`, and `destinyMinter.ts` (uses `NFTOnchainModule`).
- **Tests:** none yet.

### Testing conventions (all domains)

- Tests use `node:test` + `networkHelpers.loadFixture()` for state isolation.
- Call `loadFixture` inside each `it`, not at `describe` level (HHE10901).
- Each domain has a fixture file that deploys it through Ignition, passing environment-specific addresses as module parameters.
- Keep tests simple: `assert.equal` / `assert.notEqual` / `assert.rejects`; no `WithArgs` assertions; no abbreviations (`userOperation`, `userSmartAccount`).
