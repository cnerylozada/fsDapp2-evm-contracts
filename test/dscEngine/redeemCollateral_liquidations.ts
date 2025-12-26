import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { parseEther } from "viem";
import { deployDSCEngine } from "./utils.js";
import { machine } from "node:os";

describe("DSCEngine", async () => {
  const { networkHelpers, viem } = await network.connect();

  describe("redeemCollateralForDSC", () => {
    it("should update collateral balance", async () => {
      const { dscEngineContract, mockCollateralContract, stablecoinContract } =
        await networkHelpers.loadFixture(deployDSCEngine);

      const collateralToDeposit = {
        address: mockCollateralContract.address,
        amount: parseEther("0.2"),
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

      const collateralToRedeem = parseEther("0.1");
      await stablecoinContract.write.approve([
        dscEngineContract.address,
        dscAmount,
      ]);
      await dscEngineContract.write.redeemCollateralForDSC([
        dscAmount,
        collateralToDeposit.address,
        collateralToRedeem,
      ]);

      assert.equal(
        await mockCollateralContract.read.balanceOf([
          dscEngineContract.address,
        ]),
        collateralToDeposit.amount - collateralToRedeem
      );
    });
  });

  describe("liquidations", () => {
    it("should fail if user has HF >= 1", async () => {
      const {
        dscEngineContract,
        mockCollateralContract,
        mainUser,
        liquidator,
      } = await networkHelpers.loadFixture(deployDSCEngine);

      const dscEngineContractAsLiquidator = await viem.getContractAt(
        "DSCEngine",
        dscEngineContract.address,
        { client: { wallet: liquidator } }
      );

      await viem.assertions.revertWithCustomError(
        dscEngineContractAsLiquidator.write.liquidate([
          mainUser.account.address,
          mockCollateralContract.address,
          parseEther("1"),
        ]),
        dscEngineContract,
        "DSCEngine__NotSuitableForLiquidation"
      );
    });
  });
});
