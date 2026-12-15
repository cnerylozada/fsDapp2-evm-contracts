import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("CustomPaymasterModule", (m) => {
  // The EntryPoint the paymaster pays gas through, chosen by whoever deploys the module
  const _entryPoint = m.getParameter<string>("_entryPoint");
  // The contract whose calls the paymaster sponsors, chosen by whoever deploys the module
  const _sponsoredContract = m.getParameter<string>("_sponsoredContract");
  // The 4-byte selector of the sponsored function; it belongs to the sponsored contract
  const _sponsoredFunctionSelector = m.getParameter<string>(
    "_sponsoredFunctionSelector",
  );
  // How many accounts can be registered, and how many calls each one gets sponsored
  const _maxSponsoredUser = m.getParameter<number>("_maxSponsoredUser");
  const _maxSponsoredCallsPerUser = m.getParameter<number>(
    "_maxSponsoredCallsPerUser",
  );

  const customPaymasterContract = m.contract("CustomPaymaster", [
    _entryPoint,
    _sponsoredContract,
    _sponsoredFunctionSelector,
    _maxSponsoredUser,
    _maxSponsoredCallsPerUser,
  ]);

  return { customPaymasterContract };
});
