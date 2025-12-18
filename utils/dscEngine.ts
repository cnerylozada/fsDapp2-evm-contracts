import { CHAINID } from "./utils.js";

export const constructorInputs: Partial<
  Record<
    CHAINID,
    {
      _collateralList: string[];
      _priceFeedAddressList: string[];
    }
  >
> = {
  [CHAINID.OPTIMISMSEPOLIA]: {
    _collateralList: ["0x74A4A85C611679B73F402B36c0F84A7D2CcdFDa3"], //TODO: find WETH address
    _priceFeedAddressList: ["0xad83e7e17dc7B12FC6cAA0eD580Ea99Cf31A1d4F"],
  },
  [CHAINID.HARDHAT]: {
    _collateralList: ["0x0"],
    _priceFeedAddressList: ["0x0"],
  },
};
