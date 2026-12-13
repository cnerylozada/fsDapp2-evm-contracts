import { network } from "hardhat";
import CounterModule from "../../ignition/modules/Counter.js";
import CustomPaymaster from "../../ignition/modules/accountAbstraction/CustomPaymaster.js";

// One connection shared by the fixture and the tests, so loadFixture
// snapshots the same network the contracts are deployed on
const { networkHelpers, viem, ignition } = await network.connect();

export { networkHelpers };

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

  const {
    mockEntryPointContract,
    mockSimpleAccountFactoryContract,
    customPaymasterContract,
  } = await ignition.deploy(CustomPaymaster, {
    parameters: {
      CustomPaymasterModule: { _sponsoredContract: counterContract.address },
    },
  });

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
