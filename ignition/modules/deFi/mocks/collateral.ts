import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const MockCollateralModule = buildModule("MockCollateralModule", (m) => {
  const mainUser = m.getAccount(0);
  const mockCollateralContract = m.contract("MockCollateral", [mainUser]);

  return { mockCollateralContract };
});

export default MockCollateralModule;
