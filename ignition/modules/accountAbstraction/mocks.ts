import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Only for local deployments and tests: a live network uses the canonical EntryPoint
export default buildModule("AAMocksModule", (m) => {
  const mockEntryPointContract = m.contract("MockEntryPoint");

  const mockSimpleAccountFactoryContract = m.contract(
    "MockSimpleAccountFactory",
    [mockEntryPointContract],
  );

  return { mockEntryPointContract, mockSimpleAccountFactoryContract };
});
