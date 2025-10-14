import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const NFTOnchainModule = buildModule("NFTOnchainModule", (m) => {
  const whiteList: { walletAddress: string; chainId: number }[] = [
    {
      walletAddress: "0x54e8dc4C949eEFAdb78DB60F3feCe3A47FcBFDa1",
      chainId: 11155420,
    },
    {
      walletAddress: "0x3d4670AE7C08e5812F616E16bCf14b79a25F6F53",
      chainId: 11155420,
    },
    {
      walletAddress: "0x091C29BF5d90b6472c0e19E73C5F1f19b1259020",
      chainId: 11155420,
    },
  ];

  const usersDBContract = m.contract("UsersDB", [whiteList]);
  const merkleRoot =
    "0x8d7e12d3f18ee0c3d1642bb298f3af2bda3c23d29fda0a82121391b11681de77";
  const NFTOnChainContract = m.contract("NFTOnChain", [
    merkleRoot,
    usersDBContract,
  ]);
  return { usersDBContract, NFTOnChainContract };
});

export default NFTOnchainModule;
