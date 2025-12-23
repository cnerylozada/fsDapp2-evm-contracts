import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { parseEther } from "viem";
import { deployDSCEngine } from "./utils.js";

describe("DSCEngine", async () => {
  const { networkHelpers, viem } = await network.connect();

  describe("redeemCollateral", () => {
    it("should ...", async () => {
      const { dscEngineContract, mockCollateralContract } =
        await networkHelpers.loadFixture(deployDSCEngine);

      const collateralToDeposit = {
        address: mockCollateralContract.address,
        amount: parseEther("0.5"),
      };
      await mockCollateralContract.write.approve([
        dscEngineContract.address,
        collateralToDeposit.amount,
      ]);

      await dscEngineContract.write.depositCollateralAndMintDSC([
        collateralToDeposit.address,
        collateralToDeposit.amount,
        parseEther("100"),
      ]);
      const amountToRedeem = parseEther("0.1");
      await dscEngineContract.write.redeemCollateral([
        collateralToDeposit.address,
        amountToRedeem,
      ]);

      assert.equal(
        await mockCollateralContract.read.balanceOf([
          dscEngineContract.address,
        ]),
        collateralToDeposit.amount - amountToRedeem
      );
    });
  });

  describe("liquidations", () => {
    it("...", async () => {
      const { dscEngineContract, mockCollateralContract, mainUser } =
        await networkHelpers.loadFixture(deployDSCEngine);
    });
  });
});
