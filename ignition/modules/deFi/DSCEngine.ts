import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { constructorInputs } from "../../../utils/dscEngine";
import { CHAINID } from "../../../utils/utils";
import { network } from "hardhat";

const DSCEngineModule = buildModule("DSCEngineModule", (m) => {
  const networkId = network.config.chainId as CHAINID;
  const { _collateralList, _priceFeedAddressList } =
    constructorInputs[networkId]!;

  const stablecoinContract = m.contract("Stablecoin", [m.getAccount(0)]);

  const dscEngineContract = m.contract("DSCEngine", [
    stablecoinContract,
    m.getParameter("_collateralList", _collateralList),
    m.getParameter("_priceFeedAddressList", _priceFeedAddressList),
  ]);
  m.call(stablecoinContract, "transferOwnership", [dscEngineContract]);

  return { stablecoinContract, dscEngineContract };
});

export default DSCEngineModule;
