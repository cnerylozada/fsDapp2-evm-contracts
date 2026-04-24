import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { CHAINID } from "../../../utils/utils.js";
import { constructorInputs } from "../../../utils/dscEngine.js";
import { parseEther } from "viem";

const DSCEngineModule = buildModule("DSCEngineModule", (m) => {
  const { _collateralList, _priceFeedAddressList } =
    constructorInputs[CHAINID.HARDHAT]!;

  const stablecoinContract = m.contract("Stablecoin", [m.getAccount(0)]);
  const liquidator = m.getAccount(1);
  m.call(stablecoinContract, "mint", [liquidator, parseEther("1000")]);

  const dscEngineContract = m.contract("DSCEngine", [
    stablecoinContract,
    m.getParameter("_collateralList", _collateralList),
    m.getParameter("_priceFeedAddressList", _priceFeedAddressList),
  ]);

  m.call(stablecoinContract, "transferOwnership", [dscEngineContract]);

  return { stablecoinContract, dscEngineContract };
});

export default DSCEngineModule;
