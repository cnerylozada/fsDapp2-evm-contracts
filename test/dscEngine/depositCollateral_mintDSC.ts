import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { parseEther, zeroAddress } from "viem";
import { deployDSCEngine } from "./utils.js";

describe("DSCEngine", async () => {
  const { networkHelpers, viem } = await network.connect();

  describe("deployment", () => {
    it("should accept right inputs", async () => {
      const { dscEngineContract, stablecoinContract, mockCollateralContract } =
        await networkHelpers.loadFixture(deployDSCEngine);

      assert.equal(
        await stablecoinContract.read.owner(),
        dscEngineContract.address,
      );
      assert.deepEqual(await dscEngineContract.read.getCollateralList(), [
        mockCollateralContract.address,
      ]);
    });
  });

  describe("depositCollateralAndMintDSC", () => {
    describe("depositCollateral", () => {
      it("should fails by passing invalid params", async () => {
        const { dscEngineContract, mockCollateralContract } =
          await networkHelpers.loadFixture(deployDSCEngine);

        await viem.assertions.revertWithCustomError(
          dscEngineContract.write.depositCollateral([zeroAddress, BigInt(0)]),
          dscEngineContract,
          "DSCEngine__InvalidCollateral",
        );
        await viem.assertions.revertWithCustomError(
          dscEngineContract.write.depositCollateral([
            mockCollateralContract.address,
            parseEther("100"),
          ]),
          mockCollateralContract,
          "ERC20InsufficientAllowance",
        );
      });

      it("should accept valid collateral tokens", async () => {
        const { dscEngineContract, mockCollateralContract, mainUser } =
          await networkHelpers.loadFixture(deployDSCEngine);

        const collateralToDeposit = {
          address: mockCollateralContract.address,
          amount: parseEther("0.1"),
        };

        assert.equal(
          await dscEngineContract.read.getCollateralByUser([
            mainUser.account.address,
            collateralToDeposit.address,
          ]),
          BigInt(0),
        );

        await mockCollateralContract.write.approve([
          dscEngineContract.address,
          collateralToDeposit.amount,
        ]);
        await dscEngineContract.write.depositCollateral([
          collateralToDeposit.address,
          collateralToDeposit.amount,
        ]);
        assert.equal(
          await dscEngineContract.read.getCollateralByUser([
            mainUser.account.address,
            collateralToDeposit.address,
          ]),
          collateralToDeposit.amount,
        );

        assert.equal(
          await mockCollateralContract.read.balanceOf([
            dscEngineContract.address,
          ]),
          collateralToDeposit.amount,
        );
      });
    });

    describe("mintDSC", () => {
      it("should fails by attemting to mint more than the allowed", async () => {
        const { dscEngineContract, mainUser } =
          await networkHelpers.loadFixture(deployDSCEngine);

        await viem.assertions.revertWithCustomError(
          dscEngineContract.write.mintDSC([BigInt(0)]),
          dscEngineContract,
          "DSCEngine__ZeroOrNegativeAmount",
        );

        const MAX_ALLOWED_AMOUNT_TO_MINT =
          await dscEngineContract.read.maximumAmountToMintByUser([
            mainUser.account.address,
          ]);
        await viem.assertions.revertWithCustomError(
          dscEngineContract.write.mintDSC([
            MAX_ALLOWED_AMOUNT_TO_MINT + BigInt(1),
          ]),
          dscEngineContract,
          "DSCEngine__BreakHealthFactor",
        );
      });

      it("should receive DSC tokens", async () => {
        const {
          dscEngineContract,
          mockCollateralContract,
          stablecoinContract,
          mainUser,
        } = await networkHelpers.loadFixture(deployDSCEngine);

        const collateralToDeposit = {
          address: mockCollateralContract.address,
          amount: parseEther("0.1"),
        };

        const amountToMint = parseEther("100");

        await mockCollateralContract.write.approve([
          dscEngineContract.address,
          collateralToDeposit.amount,
        ]);
        await dscEngineContract.write.depositCollateralAndMintDSC([
          collateralToDeposit.address,
          collateralToDeposit.amount,
          amountToMint,
        ]);

        assert.equal(
          await stablecoinContract.read.balanceOf([mainUser.account.address]),
          amountToMint,
        );
        assert.equal(
          await mockCollateralContract.read.balanceOf([
            dscEngineContract.address,
          ]),
          parseEther("0.2"),
        );
      });
    });
  });
});
