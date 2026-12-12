import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { toFunctionSelector } from "viem";
import CounterModule from "../Counter.js";

export default buildModule("CustomPaymasterModule", (m) => {
  const mockEntryPointContract = m.contract("MockEntryPoint");
  const mockSimpleAccountFactoryContract = m.contract(
    "MockSimpleAccountFactory",
    [mockEntryPointContract],
  );
  const { counter } = m.useModule(CounterModule);

  // `uint` is an alias of `uint256`; selectors use the canonical type
  const _sponsoredFunctionSelector = toFunctionSelector("incBy(uint256)");
  const _maxSponsoredUser = 2;
  const _maxSponsoredCallsPerUser = 3;

  const customPaymasterContract = m.contract("CustomPaymaster", [
    mockEntryPointContract,
    counter,
    _sponsoredFunctionSelector,
    _maxSponsoredUser,
    _maxSponsoredCallsPerUser,
  ]);

  return {
    mockEntryPointContract,
    mockSimpleAccountFactoryContract,
    counterContract: counter,
    customPaymasterContract,
  };
});
