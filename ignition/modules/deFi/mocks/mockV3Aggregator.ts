import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const MockV3AggregatorModule = buildModule("MockV3AggregatorModule", (m) => {
  const _decimals = 8;
  const _initialAnswer = 349160000000;

  const mockV3AggregatorContract = m.contract("MockV3AggregatorWrapper", [
    _decimals,
    _initialAnswer,
  ]);
  return { mockV3AggregatorContract };
});

export default MockV3AggregatorModule;
