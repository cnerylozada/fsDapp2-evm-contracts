import { network } from "hardhat";
import MockCollateralModule from "../../ignition/modules/deFi/mocks/collateral.js";
import MockV3AggregatorModule from "../../ignition/modules/deFi/mocks/mockV3Aggregator.js";
import DSCEngineModule from "../../ignition/modules/deFi/DSCEngine.js";

const { viem, ignition } = await network.connect();

export const deployDSCEngine = async () => {
  const [mainUser, liquidator] = await viem.getWalletClients();

  const { mockCollateralContract } = await ignition.deploy(
    MockCollateralModule,
    {
      parameters: {
        MockCollateralModule: { _recipient: mainUser.account.address },
      },
    }
  );

  const { mockV3AggregatorContract } = await ignition.deploy(
    MockV3AggregatorModule
  );

  const { dscEngineContract, stablecoinContract } = await ignition.deploy(
    DSCEngineModule,
    {
      parameters: {
        DSCEngineModule: {
          _collateralList: [mockCollateralContract.address],
          _priceFeedAddressList: [mockV3AggregatorContract.address],
        },
      },
    }
  );

  return {
    stablecoinContract,
    mockCollateralContract,
    dscEngineContract,
    mainUser,
    liquidator,
  };
};
