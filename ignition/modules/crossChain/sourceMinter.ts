import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const ArbitrumSepoliaSourceMinterModule = buildModule(
  "ArbitrumSepoliaSourceMinterModule",
  (m) => {
    const destinyReceiver = "0xB7757be530C60039Ca7714B975F5aAb62cD9FeE5";
    const merkleRoot =
      "0x8d7e12d3f18ee0c3d1642bb298f3af2bda3c23d29fda0a82121391b11681de77";

    const arbitrumSepoliaSourceMinterContract = m.contract(
      "ArbitrumSepoliaSourceMinter",
      [destinyReceiver, merkleRoot]
    );
    return { arbitrumSepoliaSourceMinterContract };
  }
);

export default ArbitrumSepoliaSourceMinterModule;
