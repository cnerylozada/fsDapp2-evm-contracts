import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { CHAINID } from "../../../utils/utils.js";
import { constructorInputs } from "../../../utils/dscEngine.js";

const DSCEngineModule = buildModule("DSCEngineModule", (m) => {
  const { _collateralList, _priceFeedAddressList } =
    constructorInputs[CHAINID.HARDHAT]!;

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
