import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { parseEther } from "viem";
import { deployDSCEngine } from "./utils.js";

describe("DSCEngine", async () => {
  const { networkHelpers, viem } = await network.connect();

  describe("redeemCollateralForDSC", () => {
    describe("burnDSC", () => {
      it("should burn DSC tokens", async () => {
        const {
          dscEngineContract,
          mockCollateralContract,
          stablecoinContract,
          mainUser,
        } = await networkHelpers.loadFixture(deployDSCEngine);

        const collateralToDeposit = {
          address: mockCollateralContract.address,
          amount: parseEther("1"),
        };
        await mockCollateralContract.write.approve([
          dscEngineContract.address,
          collateralToDeposit.amount,
        ]);

        const amountToMint = parseEther("100");
        await dscEngineContract.write.depositCollateralAndMintDSC([
          collateralToDeposit.address,
          collateralToDeposit.amount,
          amountToMint,
        ]);

        await stablecoinContract.write.approve([
          dscEngineContract.address,
          amountToMint,
        ]);
        await dscEngineContract.write.burnDSC([amountToMint]);

        assert.equal(
          await stablecoinContract.read.balanceOf([mainUser.account.address]),
          BigInt(0),
        );
      });
    });

    describe("redeemCollateral", async () => {
      it("should revert if user try to redeem more that the deposit", async () => {
        const { mockCollateralContract, dscEngineContract } =
          await networkHelpers.loadFixture(deployDSCEngine);
        const collateralToDeposit = {
          address: mockCollateralContract.address,
          amount: parseEther("1"),
        };
        await mockCollateralContract.write.approve([
          dscEngineContract.address,
          collateralToDeposit.amount,
        ]);
        await dscEngineContract.write.depositCollateralAndMintDSC([
          mockCollateralContract.address,
          collateralToDeposit.amount,
          parseEther("100"),
        ]);
        await viem.assertions.revertWithCustomError(
          dscEngineContract.write.redeemCollateral([
            collateralToDeposit.address,
            BigInt(2) * collateralToDeposit.amount + BigInt(1),
          ]),
          dscEngineContract,
          "DSCEngine__NotEnoughBalance",
        );
      });

      it("should revert if user breaks the HF", async () => {
        const { dscEngineContract, mockCollateralContract } =
          await networkHelpers.loadFixture(deployDSCEngine);

        await viem.assertions.revertWithCustomError(
          dscEngineContract.write.redeemCollateral([
            mockCollateralContract.address,
            parseEther("1.96"),
          ]),
          dscEngineContract,
          "DSCEngine__BreakHealthFactor",
        );
      });

      it("should update collateral balance", async () => {
        const {
          dscEngineContract,
          mockCollateralContract,
          stablecoinContract,
          mainUser,
        } = await networkHelpers.loadFixture(deployDSCEngine);

        const collateralToDeposit = {
          address: mockCollateralContract.address,
          amount: parseEther("1"),
        };
        await mockCollateralContract.write.approve([
          dscEngineContract.address,
          collateralToDeposit.amount,
        ]);
        const dscAmount = parseEther("100");
        await dscEngineContract.write.depositCollateralAndMintDSC([
          collateralToDeposit.address,
          collateralToDeposit.amount,
          dscAmount,
        ]);

        const amountToBurn = parseEther("200");
        await stablecoinContract.write.approve([
          dscEngineContract.address,
          amountToBurn,
        ]);
        const collateralToRedeem = parseEther("3");
        await dscEngineContract.write.redeemCollateralForDSC([
          amountToBurn,
          collateralToDeposit.address,
          collateralToRedeem,
        ]);

        assert.equal(
          await mockCollateralContract.read.balanceOf([
            dscEngineContract.address,
          ]),
          BigInt(0),
        );

        assert.equal(
          await mockCollateralContract.read.balanceOf([
            mainUser.account.address,
          ]),
          collateralToRedeem,
        );
      });
    });
  });
});
