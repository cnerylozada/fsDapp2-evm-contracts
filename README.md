# fsDapp2 contracts

Smart contracts for a set of EVM learning projects, built with Hardhat 3 Beta, Solidity 0.8.28, TypeScript, [`viem`](https://viem.sh/) and the Node.js native test runner ([`node:test`](https://nodejs.org/api/test.html)). Deployments use Hardhat Ignition.

## Project layout

Each folder in `contracts/` is a **domain**: one topic, with its own features. Every domain uses the same folder names:

| Path                           | Contents                                              |
| ------------------------------ | ----------------------------------------------------- |
| `contracts/<domain>/`          | The domain's contracts (mocks for tests live beside them or in `mocks/`) |
| `ignition/modules/<domain>/`   | Ignition modules that deploy them                     |
| `test/<domain>/`               | `node:test` tests, with a fixture file that deploys the domain |

The one exception: the `deFi` tests live in `test/dscEngine/`.

| Domain                                                | Topic                                              | Tests |
| ----------------------------------------------------- | -------------------------------------------------- | ----- |
| [`deFi`](#defi-over-collateralized-stablecoin)        | Over-collateralized stablecoin with Chainlink feeds | ✅ `test/dscEngine/` |
| [`accountAbstraction`](#accountabstraction-erc-4337-paymaster-and-farm-records) | ERC-4337 paymaster that sponsors gas, and tamper-evident `FarmRecords` | ✅ `test/accountAbstraction/` |
| [`claimNFT`](#claimnft-whitelist-nft-claiming)        | Whitelist NFT claiming with Merkle proofs          | — |
| [`crossChain`](#crosschain-ccip-nft-minting)          | Chainlink CCIP minting from Arbitrum Sepolia to Optimism Sepolia | — |

## Domains

Every domain section has the same parts:

- **Purpose:** what the domain is about.
- **Contracts:** each contract and its role.
- **Features:** what a user or admin can do.
- **Rules:** limits, checks and constants the contracts enforce.
- **Ignition modules:** what each module deploys and which parameters it takes.
- **Tests:** what is covered, and how the fixture deploys the domain.
- **Notes:** limitations and things to know before deploying.

---

### `deFi`: over-collateralized stablecoin

**Purpose**

Users lock ERC-20 collateral and mint a USD-pegged stablecoin against it, priced with Chainlink feeds.

**Contracts**

| Contract                        | Role                                                        |
| ------------------------------- | ----------------------------------------------------------- |
| `DSCEngine`                     | Holds collateral, mints and burns the stablecoin, runs liquidations |
| `Stablecoin`                    | ERC-20 (burnable). Owned by `DSCEngine`, the only one that can mint and burn |
| `mocks/MockCollateral`          | ERC-20 collateral for tests                                  |
| `mocks/MockV3AggregatorWrapper` | Chainlink `MockV3Aggregator` wrapper, so Hardhat generates its artifact |

**Features**

- Deposit collateral: `depositCollateral`, or `depositCollateralAndMintDSC` to do both at once.
- Mint the stablecoin: `mintDSC`, up to `maximumAmountToMintByUser`.
- Burn and withdraw: `burnDSC`, `redeemCollateral`, or `redeemCollateralForDSC` to do both at once.
- Liquidate an unhealthy position: `liquidate(borrower, collateral, debtToCover)`.

**Rules**

- Each collateral token has one Chainlink price feed (8 decimals). Collateral tokens use 18 decimals.
- Minimum collateral ratio: 150%. The health factor threshold is `1e18`; below it the position can be liquidated.
- Minting or redeeming that would break the health factor reverts.
- The liquidator pays the debt and receives 120% of its value in collateral. A liquidation must improve the borrower's health factor.

**Ignition modules** (`ignition/modules/deFi/`)

- `DSCEngine.ts`: deploys `Stablecoin`, mints 1000 tokens to account 1 (the test liquidator), deploys `DSCEngine` and hands it ownership of the stablecoin. Parameters: `_collateralList`, `_priceFeedAddressList` (defaults per chain come from `utils/dscEngine.ts`).
- `mocks/collateral.ts`, `mocks/mockV3Aggregator.ts`: the test collateral and a price feed (8 decimals, initial answer 2333.1 USD).

**Tests** (`test/dscEngine/`)

- `utils.ts` (`deployDSCEngine`) deploys the mocks and passes their addresses as `DSCEngineModule` parameters.
- `depositCollateral_mintDSC.ts`: deployment, invalid deposits, minting over the limit, minting.
- `redeemCollateral.ts`: burning, redeeming more than deposited, redeeming that breaks the health factor.
- `liquidate.ts`: rejecting healthy positions, balances of borrower and liquidator after a liquidation.

**Notes**

- The Optimism Sepolia collateral address in `utils/dscEngine.ts` is still a TODO (WETH).

---

### `accountAbstraction`: ERC-4337 paymaster and farm records

**Purpose**

Pay the gas of userOperations for a limited group of smart accounts, so users can call one function on one contract without holding ETH. Built on [`@account-abstraction/contracts`](https://github.com/eth-infinitism/account-abstraction) v0.7 (EntryPoint v0.7), the newest version that thirdweb smart wallets support.

**Contracts**

| Contract                   | Role                                                              |
| -------------------------- | ----------------------------------------------------------------- |
| `CustomPaymaster`          | Paymaster (extends `BasePaymaster`) that checks and sponsors userOperations |
| `FarmRecords`              | Stores a hash per `[caller][recordId]` so data kept off-chain can be verified later |
| `mocks/MockEntryPoint`     | npm `EntryPoint` wrapper, so Hardhat generates its artifact       |
| `mocks/MockSimpleAccountFactory` | npm `SimpleAccountFactory` wrapper; deploys users' `SimpleAccount`s |

**Features**

- The owner registers smart accounts as sponsored members: `registerAccount(account)` (`onlyOwner`). An account can be registered before it is deployed, because its address is known in advance.
- Registered accounts send userOperations that the paymaster pays for. The user and their smart account spend no ETH.
- The first userOperation can also deploy the smart account (through `initCode`).
- `FarmRecords.record(recordId, canonicalHash)` stores the hash and block time under the caller. `verifyRecord(user, recordId, canonicalHash)` returns `true` only if that record exists with that hash. `getRecord(user, recordId)` returns the stored hash and time, and `isRecorded(user, recordId)` says whether it exists. Each new record emits `Recorded`.
- The paymaster is funded through the EntryPoint: `entryPoint.depositTo(paymaster)` (or the paymaster's `deposit()`), checked with `entryPoint.balanceOf(paymaster)`.

**Rules**

Set in the constructor: `_entryPoint`, `_sponsoredContract`, `_sponsoredFunctionSelector`, `_maxSponsoredUser`, `_maxSponsoredCallsPerUser`.

- Registration reverts once `_maxSponsoredUser` accounts are registered, or if the account is already registered.
- `_validatePaymasterUserOp` checks the userOperation's `callData`, in this order:
  1. It calls the smart account's `execute(address,uint256,bytes)` (`EXECUTE_SELECTOR`, defined in the paymaster because v0.7 `BaseAccount` has no `execute`; `SimpleAccount` and thirdweb's account use this signature). `executeBatch` and other functions are not sponsored.
  2. `target` is the sponsored contract.
  3. `value` is 0 (no ETH transfers).
  4. `data` calls the sponsored function.
  5. The sender (smart account) is registered.
  6. The sender has not used up its sponsored calls.
- If any check fails the paymaster reverts and the EntryPoint rejects the userOperation (`AA33 reverted`).
- `FarmRecords` records are write-once: a second `record` with the same `recordId` from the same caller reverts (`AlreadyRecorded`), and a zero hash reverts (`EmptyHash`). Other callers cannot touch the record, because the key includes `msg.sender`. Anyone can write under their own address; the contract has no access gate. For a sponsored call, `msg.sender` is the user's smart account.
- After a sponsored call runs, `_postOp` counts it toward the account's limit.
- The owner is the deployer (Ownable2Step). It can be handed to a backend wallet with `transferOwnership` + `acceptOwnership`.

**Ignition modules** (`ignition/modules/accountAbstraction/`)

- `customPaymaster.ts`: deploys `CustomPaymaster`. Parameters: `_entryPoint`, `_sponsoredContract`, `_sponsoredFunctionSelector`, `_maxSponsoredUser` and `_maxSponsoredCallsPerUser` (all required, no default).
- `farmRecords.ts`: deploys `FarmRecords` (no parameters).
- `mocks.ts`: deploys `MockEntryPoint` and `MockSimpleAccountFactory`, for local deployments and tests.

```ts
await ignition.deploy(CustomPaymaster, {
  parameters: {
    CustomPaymasterModule: {
      _entryPoint: mockEntryPointContract.address,
      _sponsoredContract: counterContract.address,
      _sponsoredFunctionSelector: toFunctionSelector("incBy(uint256)"),
      _maxSponsoredUser: 2,
      _maxSponsoredCallsPerUser: 3,
    },
  },
});
```

On a live network, the parameters come from `ignition/parameters.json` (keyed by module ID; `_entryPoint` is the canonical EntryPoint v0.7, `0x0000000071727De22E5E9d8BAf0edAc6f37da032`):

```shell
npx hardhat ignition deploy --network sepolia ignition/modules/accountAbstraction/customPaymaster.ts --parameters ignition/parameters.json --deployment-id sepolia-paymaster-v07 --verify
```

The parameters are immutable, so a different sponsored contract or limits means deploying a new paymaster under a new `--deployment-id`. After deploying: fund it with `depositTo(paymaster)` on the EntryPoint, stake it with `addStake(unstakeDelaySec)` (bundlers expect a stake because the paymaster returns a context), and register the smart accounts with `registerAccount`.

**Tests** (`test/accountAbstraction/`)

- `fixtures.ts` deploys `Counter` and the mocks, then passes the mock EntryPoint address, Counter's address and the `incBy(uint256)` selector as `_entryPoint`, `_sponsoredContract` and `_sponsoredFunctionSelector`, plus limits of 2 users and 3 calls per user. Roles: `deployer` (owns and funds the paymaster), `bundler` (submits `handleOps`), `userA` / `userB` / `userC` (sign userOperations and own smart accounts).
- `userOperationHelpers.ts` gets the smart account address, builds a `PackedUserOperation` (with `initCode` and `paymasterAndData`) and signs it the v0.7 way: it reads the hash from the EntryPoint's `getUserOpHash` and signs it with `signMessage` (`eth_sign`-style), which `SimpleAccount` verifies.
- `customPaymaster.ts`: deployment; a userOperation from an unregistered account is rejected; a registered account's first userOperation deploys the account and calls `incBy`, paid from the paymaster's deposit while the user's balance stays the same.
- `customPaymasterPolicies.ts`: rejects `decBy` instead of `incBy`, a call over the per-user limit, and registering more than the max number of users.
- `farmRecords.ts` (own `deployFarmRecords`, using the connection exported by `fixtures.ts`): the canonical JSON hashes to the expected `keccak256(stringToBytes(json))`; a recorded hash verifies and a tampered one does not; overwriting is rejected; another user cannot touch a record; an unrecorded record does not verify.

**Notes**

- The hash is computed off-chain over the exact JSON string, so the app must serialize it the same way every time (same key order, no extra whitespace).
- `mocks.ts` is only for local deployments and tests. On a live network, pass the canonical EntryPoint v0.7 address as `_entryPoint`.
- `CustomPaymaster.sol` and `FarmRecords.sol` have a `// Version N` comment above the contract. Change the number before each deploy so the bytecode, and its Etherscan verification, is unique.
- A paymaster only works with the EntryPoint version it was built for: deployed against v0.6 or v0.8 it fails (the `BasePaymaster` constructor checks the EntryPoint interface).
- With thirdweb, use `DEFAULT_ACCOUNT_FACTORY_V0_7` and a `paymaster` override pointing to this paymaster; `sponsorGas: true` would use thirdweb's own paymaster instead.
- The optimizer is enabled in `hardhat.config.ts`: without it the EntryPoint is over the 24KB contract size limit and its deployment reverts.

---

### `claimNFT`: whitelist NFT claiming

**Purpose**

Let a whitelist of users claim one on-chain NFT (a discount coupon) each, proving they are on the list with a Merkle proof.

**Contracts**

| Contract           | Role                                                              |
| ------------------ | ----------------------------------------------------------------- |
| `WhiteListFactory` | Creates a whitelist: deploys a `UsersDB`, an `NFTOnChain` and an `OptimismSepoliaDestinyMinter`, and keeps a list of what it created |
| `UsersDB`          | Stores the whitelist's users (`walletAddress`, `chainId`)         |
| `NFTOnChain`       | ERC-721 "DiscountCoupon" (URI storage, burnable, enumerable) with an on-chain token URI |

**Features**

- Create a whitelist from a list of users and its Merkle root: `createWhiteList(users, merkleRoot)`.
- Link the Arbitrum source minter to a whitelist after it is deployed: `setSourceMinter(destinyMinter, sourceMinter)`.
- Claim the NFT: `claimNFT(proof, user)`.

**Rules**

- A user can claim only if the Merkle proof for `(walletAddress, chainId)` matches the root (`Utils.isUserInList`).
- One NFT per wallet; a second claim reverts with `NotAllowedToClaim`.
- The token URI (image and metadata) is generated on-chain by `Utils`.

**Ignition modules** (`ignition/modules/claimNFT/`)

- `NFTOnchain.ts`: deploys `UsersDB` with a hardcoded 3-user list and `NFTOnChain` with its hardcoded Merkle root.
- `whiteListFactory.ts`: deploys `WhiteListFactory`.

**Tests**

None yet.

**Notes**

- `WhiteListFactory` imports `OptimismSepoliaDestinyMinter` from `crossChain`, so the two domains are linked.

---

### `crossChain`: CCIP NFT minting

**Purpose**

Claim a `claimNFT` coupon on Optimism Sepolia by sending a Chainlink CCIP message from Arbitrum Sepolia.

**Contracts**

| Contract                       | Role                                                            |
| ------------------------------ | --------------------------------------------------------------- |
| `ArbitrumSepoliaSourceMinter`  | Checks the Merkle proof and sends a CCIP message (paid in LINK) |
| `SourceMinterFactory`          | Deploys `ArbitrumSepoliaSourceMinter`s                          |
| `OptimismSepoliaDestinyMinter` | CCIP receiver; forwards the message to `NFTOnChain.claimNFT`    |

**Features**

- Get the CCIP fee for a claim: `getFee(proof, user)`.
- Send a claim across chains: `sendMessage(proof, user)`.
- Create a source minter for a whitelist: `createSourceMinter(destinyMinter, merkleRoot)`.

**Rules**

- The source minter checks the Merkle proof before sending, and reverts with `NotAllowedToClaim` otherwise.
- Fees are paid in LINK from the source minter's own balance; it reverts if the balance is too low.
- Router, LINK token and Optimism Sepolia chain selector are hardcoded for Arbitrum Sepolia → Optimism Sepolia.

**Ignition modules** (`ignition/modules/crossChain/`)

- `sourceMinter.ts`: deploys `ArbitrumSepoliaSourceMinter` with a hardcoded receiver and Merkle root.
- `sourceMinterFactory.ts`: deploys `SourceMinterFactory`.
- `destinyMinter.ts`: deploys `OptimismSepoliaDestinyMinter`, using `NFTOnChain` from the `claimNFT` module.

**Tests**

None yet.

**Notes**

- Only works on Arbitrum Sepolia and Optimism Sepolia: the CCIP addresses are hardcoded, so it cannot run on the local Hardhat network.
- The source minter must hold LINK before `sendMessage`.

---

### Shared and sample contracts

Files directly in `contracts/`, outside any domain:

- `Utils.sol`: library shared by `claimNFT` and `crossChain` (Merkle checks, on-chain token URI).
- `Counter.sol`: sample counter (`inc`, `incBy`, `decBy`); used as the sponsored contract in the `accountAbstraction` tests. `Counter.t.sol` holds its Foundry-style tests.
- `Lock.sol`, `Staking.sol`: Hardhat sample and an NFT-coupon redemption example.

## Usage

### Running tests

```shell
# All tests
npx hardhat test

# Only Solidity (Foundry-style) tests, or only node:test tests
npx hardhat test solidity
npx hardhat test nodejs

# A single file
npx hardhat test nodejs test/accountAbstraction/customPaymaster.ts
```

### Configuration variables

The `sepolia` network reads two configuration variables. Set them with the `hardhat-keystore` plugin:

```shell
npx hardhat keystore set ALCHEMY_ETHEREUM_SEPOLIA
npx hardhat keystore set MAIN_DEPLOYER_PRIVATE_KEY
```

### Deploying

```shell
# Local simulated chain
npx hardhat ignition deploy ignition/modules/deFi/DSCEngine.ts

# Sepolia
npx hardhat ignition deploy --network sepolia ignition/modules/deFi/DSCEngine.ts
```

Modules that take parameters (such as `CustomPaymasterModule`'s `_entryPoint`, `_sponsoredContract`, `_sponsoredFunctionSelector`, `_maxSponsoredUser` and `_maxSponsoredCallsPerUser`) need them passed with `--parameters <file.json>`.

## Adding a domain

1. Put the contracts in `contracts/<domain>/`. Wrap npm or library contracts you need to deploy in a `Mock*` contract so Hardhat generates artifacts for them.
2. Add its Ignition modules in `ignition/modules/<domain>/`. Turn addresses that depend on the environment into module parameters.
3. Add tests in `test/<domain>/`, with a fixture file that deploys the domain.
4. Add a section to this README with the same parts as the others: Purpose, Contracts, Features, Rules, Ignition modules, Tests, Notes.
