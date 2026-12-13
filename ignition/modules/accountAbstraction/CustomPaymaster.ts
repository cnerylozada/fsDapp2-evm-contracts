import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { toFunctionSelector } from "viem";

export default buildModule("CustomPaymasterModule", (m) => {
  const mockEntryPointContract = m.contract("MockEntryPoint");

  const mockSimpleAccountFactoryContract = m.contract(
    "MockSimpleAccountFactory",
    [mockEntryPointContract],
  );

  // The contract whose calls the paymaster sponsors, chosen by whoever deploys the module
  const _sponsoredContract = m.getParameter<string>("_sponsoredContract");
  // `uint` is an alias of `uint256`; selectors use the canonical type
  const _sponsoredFunctionSelector = toFunctionSelector("incBy(uint256)");
  const _maxSponsoredUser = 2;
  const _maxSponsoredCallsPerUser = 3;

  const customPaymasterContract = m.contract("CustomPaymaster", [
    mockEntryPointContract,
    _sponsoredContract,
    _sponsoredFunctionSelector,
    _maxSponsoredUser,
    _maxSponsoredCallsPerUser,
  ]);

  return {
    mockEntryPointContract,
    mockSimpleAccountFactoryContract,
    customPaymasterContract,
  };
});
