import { describe, it } from "node:test";
import { network } from "hardhat";
import { parseEther } from "viem";
import { deployDSCEngine } from "./utils.js";
import assert from "node:assert/strict";

const { viem, networkHelpers } = await network.connect();

describe("DSCEngine", () => {
  describe("liquidations", async () => {
    it("should fail if user has HF >= 1", async () => {
      const {
        dscEngineContract,
        mockCollateralContract,
        mainUser,
        liquidator,
      } = await networkHelpers.loadFixture(deployDSCEngine);

      const collaterToDeposit = {
        address: mockCollateralContract.address,
        amount: parseEther("1"),
      };

      await mockCollateralContract.write.approve([
        dscEngineContract.address,
        collaterToDeposit.amount,
      ]);
      await dscEngineContract.write.depositCollateralAndMintDSC([
        collaterToDeposit.address,
        collaterToDeposit.amount,
        parseEther("1000"),
      ]);

      const dscEngineContractAsLiquidator = await viem.getContractAt(
        "DSCEngine",
        dscEngineContract.address,
        { client: { wallet: liquidator } },
      );
      await viem.assertions.revertWithCustomError(
        dscEngineContractAsLiquidator.write.liquidate([
          mainUser.account.address,
          collaterToDeposit.address,
          collaterToDeposit.amount,
        ]),
        dscEngineContract,
        "DSCEngine__NotSuitableForLiquidation",
      );
    });

    it("should update balance both debtor and liquidator", async () => {
      const {
        dscEngineContract,
        mockCollateralContract,
        stablecoinContract,
        mainUser,
        liquidator,
        mockV3AggregatorContract,
      } = await networkHelpers.loadFixture(deployDSCEngine);

      await mockV3AggregatorContract.write.updateAnswer([BigInt(1220 * 1e8)]);
      const initialDebtorCollateralBalance =
        await dscEngineContract.read.getCollateralByUser([
          mainUser.account.address,
          mockCollateralContract.address,
        ]);

      const dscEngineContractAsLiquidator = await viem.getContractAt(
        "DSCEngine",
        dscEngineContract.address,
        { client: { wallet: liquidator } },
      );
      const stablecoinContractAsLiquidator = await viem.getContractAt(
        "Stablecoin",
        stablecoinContract.address,
        { client: { wallet: liquidator } },
      );

      const debtToCover = parseEther(`700`);
      await stablecoinContractAsLiquidator.write.approve([
        dscEngineContract.address,
        debtToCover,
      ]);

      await dscEngineContractAsLiquidator.write.liquidate([
        mainUser.account.address,
        mockCollateralContract.address,
        debtToCover,
      ]);
      const events = await dscEngineContract.getEvents.CollateralTransfered();
      const amountToLiquidator = events[0].args._amountToLiquidator;

      const finalDebtorCollateralBalance =
        await dscEngineContract.read.getCollateralByUser([
          mainUser.account.address,
          mockCollateralContract.address,
        ]);
      assert.equal(
        initialDebtorCollateralBalance - finalDebtorCollateralBalance,
        amountToLiquidator,
      );

      const liquidatorCollateralBalance =
        await mockCollateralContract.read.balanceOf([
          liquidator.account.address,
        ]);
      assert.equal(liquidatorCollateralBalance, amountToLiquidator);
    });
  });
});
