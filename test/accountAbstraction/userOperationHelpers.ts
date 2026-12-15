import {
  concat,
  encodeFunctionData,
  parseAbi,
  parseGwei,
  toHex,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";

// SimpleAccount and its factory come from npm (no local artifacts),
// so declare only the bits of their ABIs the tests use
export const simpleAccountAbi = parseAbi([
  "function execute(address dest, uint256 value, bytes func)",
  "function owner() view returns (address)",
]);

const simpleAccountFactoryAbi = parseAbi([
  "function createAccount(address owner, uint256 salt) returns (address)",
  "function getAddress(address owner, uint256 salt) view returns (address)",
]);

const entryPointAbi = parseAbi([
  "function getNonce(address sender, uint192 key) view returns (uint256)",
  "struct PackedUserOperation { address sender; uint256 nonce; bytes initCode; bytes callData; bytes32 accountGasLimits; uint256 preVerificationGas; bytes32 gasFees; bytes paymasterAndData; bytes signature; }",
  "function getUserOpHash(PackedUserOperation userOp) view returns (bytes32)",
]);

type PackedUserOperation = {
  sender: Address;
  nonce: bigint;
  initCode: Hex;
  callData: Hex;
  accountGasLimits: Hex;
  preVerificationGas: bigint;
  gasFees: Hex;
  paymasterAndData: Hex;
  signature: Hex;
};

// Fixed gas values, generous enough for local tests
const GAS = {
  verificationGasLimit: 1_000_000n, // covers deploying the account on the first userOperation
  callGasLimit: 200_000n,
  preVerificationGas: 50_000n,
  paymasterVerificationGasLimit: 100_000n,
  paymasterPostOpGasLimit: 50_000n,
  maxPriorityFeePerGas: parseGwei("1"),
  maxFeePerGas: parseGwei("10"),
};

// Two uint128 values packed into one bytes32 (high | low)
const packUint128 = (high: bigint, low: bigint) =>
  concat([toHex(high, { size: 16 }), toHex(low, { size: 16 })]);

// Counterfactual address of the owner's smart account (works before it is deployed)
export const getSmartAccountAddress = (
  publicClient: PublicClient,
  factory: Address,
  owner: Address,
) =>
  publicClient.readContract({
    address: factory,
    abi: simpleAccountFactoryAbi,
    functionName: "getAddress",
    args: [owner, 0n],
  });

// Unsigned userOperation where the owner's smart account calls `target` with `data`,
// sponsored by `paymaster`
export const buildUserOperation = async ({
  publicClient,
  entryPoint,
  factory,
  paymaster,
  owner,
  target,
  data,
}: {
  publicClient: PublicClient;
  entryPoint: Address;
  factory: Address;
  paymaster: Address;
  owner: Address;
  target: Address;
  data: Hex;
}): Promise<PackedUserOperation> => {
  const sender = await getSmartAccountAddress(publicClient, factory, owner);

  // initCode only on the first userOperation: once the account exists,
  // the EntryPoint rejects a non-empty initCode (AA10 sender already constructed)
  const isDeployed =
    (await publicClient.getCode({ address: sender })) !== undefined;
  const initCode = isDeployed
    ? "0x"
    : concat([
        factory,
        encodeFunctionData({
          abi: simpleAccountFactoryAbi,
          functionName: "createAccount",
          args: [owner, 0n],
        }),
      ]);

  return {
    sender,
    // The EntryPoint tracks the nonce, so every new userOperation gets the next one
    nonce: await publicClient.readContract({
      address: entryPoint,
      abi: entryPointAbi,
      functionName: "getNonce",
      args: [sender, 0n],
    }),
    initCode,
    // account.execute(target, 0, data)
    callData: encodeFunctionData({
      abi: simpleAccountAbi,
      functionName: "execute",
      args: [target, 0n, data],
    }),
    accountGasLimits: packUint128(GAS.verificationGasLimit, GAS.callGasLimit),
    preVerificationGas: GAS.preVerificationGas,
    gasFees: packUint128(GAS.maxPriorityFeePerGas, GAS.maxFeePerGas),
    // paymaster address + its verification gas limit + its postOp gas limit
    paymasterAndData: concat([
      paymaster,
      toHex(GAS.paymasterVerificationGasLimit, { size: 16 }),
      toHex(GAS.paymasterPostOpGasLimit, { size: 16 }),
    ]),
    signature: "0x",
  };
};

// The owner signs the userOperation hash as a normal message.
// The EntryPoint computes the hash; v0.7 SimpleAccount checks the signature against it.
export const signUserOperation = async ({
  publicClient,
  walletClient,
  entryPoint,
  userOperation,
}: {
  publicClient: PublicClient;
  walletClient: WalletClient;
  entryPoint: Address;
  userOperation: PackedUserOperation;
}): Promise<PackedUserOperation> => {
  const userOperationHash = await publicClient.readContract({
    address: entryPoint,
    abi: entryPointAbi,
    functionName: "getUserOpHash",
    args: [userOperation],
  });

  const signature = await walletClient.signMessage({
    account: walletClient.account!,
    message: { raw: userOperationHash },
  });

  return { ...userOperation, signature };
};
