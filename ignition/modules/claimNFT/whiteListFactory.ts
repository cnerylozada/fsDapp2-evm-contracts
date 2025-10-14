import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const WhiteListFactoryModule = buildModule("WhiteListFactoryModule", (m) => {
  const whiteListFactoryContract = m.contract("WhiteListFactory", []);
  return { whiteListFactoryContract };
});

export default WhiteListFactoryModule;
