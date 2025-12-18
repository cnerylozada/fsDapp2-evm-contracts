import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import NFTOnchainModule from "../claimNFT/NFTOnchain.js";

const OptimismSepoliaDestinyMinterModule = buildModule(
  "OptimismSepoliaDestinyMinterModule",
  (m) => {
    const { NFTOnChainContract } = m.useModule(NFTOnchainModule);

    const optimismSepoliaDestinyMinterContract = m.contract(
      "OptimismSepoliaDestinyMinter",
      [NFTOnChainContract]
    );
    return { optimismSepoliaDestinyMinterContract };
  }
);

export default OptimismSepoliaDestinyMinterModule;
