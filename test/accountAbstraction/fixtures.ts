import { network } from "hardhat";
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
  // user:     signs userOps and owns the smart account
  const [deployer, bundler, user] = await viem.getWalletClients();

  const {
    counterContract,
    mockEntryPointContract,
    mockSimpleAccountFactoryContract,
    customPaymasterContract,
  } = await ignition.deploy(CustomPaymaster);

  const publicClient = await viem.getPublicClient();

  return {
    counterContract,
    mockEntryPointContract,
    mockSimpleAccountFactoryContract,
    customPaymasterContract,
    deployer,
    bundler,
    user,
    publicClient,
  };
};
