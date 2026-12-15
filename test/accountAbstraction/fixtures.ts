import { network } from "hardhat";
import { toFunctionSelector } from "viem";
import CounterModule from "../../ignition/modules/Counter.js";
import AAMocksModule from "../../ignition/modules/accountAbstraction/mocks.js";
import CustomPaymasterModule from "../../ignition/modules/accountAbstraction/customPaymaster.js";

// One connection shared by the fixture and the tests, so loadFixture
// snapshots the same network the contracts are deployed on
const { networkHelpers, viem, ignition } = await network.connect();

export { networkHelpers, viem, ignition };

export const deployCustomPaymaster = async () => {
  // Roles:
  // deployer: deploys the contracts (Ignition uses the first account by default)
  //           and funds the paymaster's deposit on the EntryPoint
  // bundler:  submits userOps through handleOps
  // userA, userB, userC: sign userOps and own their smart accounts
  const [deployer, bundler, userA, userB, userC] =
    await viem.getWalletClients();

  // Counter is the contract the paymaster will sponsor
  const { counter: counterContract } = await ignition.deploy(CounterModule);

  const { mockEntryPointContract, mockSimpleAccountFactoryContract } =
    await ignition.deploy(AAMocksModule);

  const { customPaymasterContract } = await ignition.deploy(
    CustomPaymasterModule,
    {
      parameters: {
        CustomPaymasterModule: {
          _entryPoint: mockEntryPointContract.address,
          _sponsoredContract: counterContract.address,
          // `uint` is an alias of `uint256`; selectors use the canonical type
          _sponsoredFunctionSelector: toFunctionSelector("incBy(uint256)"),
          _maxSponsoredUser: 2,
          _maxSponsoredCallsPerUser: 3,
        },
      },
    },
  );

  const publicClient = await viem.getPublicClient();

  return {
    counterContract,
    mockEntryPointContract,
    mockSimpleAccountFactoryContract,
    customPaymasterContract,
    deployer,
    bundler,
    userA,
    userB,
    userC,
    publicClient,
  };
};
