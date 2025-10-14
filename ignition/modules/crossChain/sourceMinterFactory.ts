import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const SourceMinterFactoryModule = buildModule(
  "SourceMinterFactoryModule",
  (m) => {
    const sourceMinterFactoryContract = m.contract("SourceMinterFactory", []);
    return { sourceMinterFactoryContract };
  }
);

export default SourceMinterFactoryModule;
