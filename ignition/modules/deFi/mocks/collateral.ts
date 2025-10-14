import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const MockCollateralModule = buildModule("MockCollateralModule", (m) => {
  const mockCollateralContract = m.contract("MockCollateral", [
    m.getParameter("_recipient", "0x0"),
  ]);
  return { mockCollateralContract };
});

export default MockCollateralModule;
