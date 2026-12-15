import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("FarmRecordsModule", (m) => {
  const farmRecordsContract = m.contract("FarmRecords");

  return { farmRecordsContract };
});
