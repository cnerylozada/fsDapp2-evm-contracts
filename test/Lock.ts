import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseGwei, getAddress } from "viem";
import { network } from "hardhat";
import LockModule from "../ignition/modules/Lock.js";

const { viem, networkHelpers, ignition } = await network.connect();

describe("Lock", async function () {
  async function deployOneYearLockFixture() {
    const ONE_YEAR_IN_SECS = 365 * 24 * 60 * 60;

    const lockedAmount = parseGwei("1");
    const unlockTime = BigInt(
      (await networkHelpers.time.latest()) + ONE_YEAR_IN_SECS
    );

    // Contracts are deployed using the first signer/account by default
    const [owner, otherAccount] = await viem.getWalletClients();

    const { lockContract } = await ignition.deploy(LockModule, {
      parameters: { LockModule: { unlockTime, lockedAmount } },
    });

    const publicClient = await viem.getPublicClient();

    return {
      lockContract,
      unlockTime,
      lockedAmount,
      owner,
      otherAccount,
      publicClient,
    };
  }

  describe("Deployment", function () {
    it("Should set the right unlockTime", async function () {
      const { lockContract, unlockTime } = await networkHelpers.loadFixture(
        deployOneYearLockFixture
      );

      assert.equal(await lockContract.read.unlockTime(), unlockTime);
    });

    it("Should set the right owner", async function () {
      const { lockContract, owner } = await networkHelpers.loadFixture(
        deployOneYearLockFixture
      );
      assert.equal(
        await lockContract.read.owner(),
        getAddress(owner.account.address)
      );
    });

    it("Should receive and store the funds to lock", async function () {
      const { lockContract, lockedAmount, publicClient } =
        await networkHelpers.loadFixture(deployOneYearLockFixture);

      assert.equal(
        await publicClient.getBalance({
          address: lockContract.address,
        }),
        lockedAmount
      );
    });

    it("Should fail if the unlockTime is not in the future", async function () {
      // We don't use the fixture here because we want a different deployment
      const latestTime = BigInt(await networkHelpers.time.latest());

      try {
        await viem.deployContract("Lock", [latestTime], {
          value: 1n,
        });
      } catch (error) {
        assert.ok(
          (error as any).details.includes("Unlock time should be in the future")
        );
      }
    });
  });

  describe("Withdrawals", function () {
    describe("Validations", function () {
      it("Should revert with the right error if called too soon", async function () {
        const { lockContract } = await networkHelpers.loadFixture(
          deployOneYearLockFixture
        );

        await viem.assertions.revertWith(
          lockContract.write.withdraw(),
          "You can't withdraw yet"
        );
      });
      it("Should revert with the right error if called from another account", async function () {
        const { lockContract, unlockTime, otherAccount } =
          await networkHelpers.loadFixture(deployOneYearLockFixture);

        // We can increase the time in Hardhat Network
        await networkHelpers.time.increaseTo(unlockTime);
        // We retrieve the contract with a different account to send a transaction
        const lockAsOtherAccount = await viem.getContractAt(
          "Lock",
          lockContract.address,
          { client: { wallet: otherAccount } }
        );

        await viem.assertions.revertWith(
          lockAsOtherAccount.write.withdraw(),
          "You aren't the owner"
        );
      });
      it("Shouldn't fail if the unlockTime has arrived and the owner calls it", async function () {
        const { lockContract, unlockTime } = await networkHelpers.loadFixture(
          deployOneYearLockFixture
        );

        // Transactions are sent using the first signer by default
        await networkHelpers.time.increaseTo(unlockTime);
        assert.ok(await lockContract.write.withdraw());
      });
    });

    describe("Events", function () {
      it("Should emit an event on withdrawals", async function () {
        const { lockContract, unlockTime, publicClient, lockedAmount } =
          await networkHelpers.loadFixture(deployOneYearLockFixture);

        await networkHelpers.time.increaseTo(unlockTime);

        const hash = await lockContract.write.withdraw();
        await publicClient.waitForTransactionReceipt({ hash });

        // get the withdrawal events in the latest block
        const withdrawalEvents = await lockContract.getEvents.Withdrawal();
        assert.equal(withdrawalEvents.length, 1);
        assert.equal(withdrawalEvents[0].args.amount, lockedAmount);
      });
    });
  });
});
