import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { getAbiItem, getAddress, parseEther, toFunctionSelector } from "viem";
import CustomPaymaster from "../../ignition/modules/accountAbstraction/CustomPaymaster.js";

describe("CustomPaymaster", async () => {
  const { networkHelpers, viem, ignition } = await network.connect();

  const deployCustomPaymaster = async () => {
    // Contracts are deployed using the first signer/account by default
    const [mainUser] = await viem.getWalletClients();

    const { counterContract, mockEntryPointContract, customPaymasterContract } =
      await ignition.deploy(CustomPaymaster);

    const publicClient = await viem.getPublicClient();

    return {
      counterContract,
      mockEntryPointContract,
      customPaymasterContract,
      mainUser,
      publicClient,
    };
  };

  describe("Deployment", async () => {
    it("should set the EntryPoint, sponsored contract and incBy selector from constructor args", async () => {
      const {
        counterContract,
        mockEntryPointContract,
        customPaymasterContract,
        mainUser,
      } = await networkHelpers.loadFixture(deployCustomPaymaster);

      assert.equal(
        await customPaymasterContract.read.owner(),
        getAddress(mainUser.account.address),
      );
      assert.equal(
        await mockEntryPointContract.read.balanceOf([
          getAddress(customPaymasterContract.address),
        ]),
        BigInt(0),
      );

      const paymasterEntryPoint =
        await customPaymasterContract.read.entryPoint();

      assert.equal(
        getAddress(paymasterEntryPoint),
        getAddress(mockEntryPointContract.address),
      );

      const sponsoredContract =
        await customPaymasterContract.read.i_sponsoredContract();

      assert.equal(
        getAddress(sponsoredContract),
        getAddress(counterContract.address),
      );

      const sponsoredFunctionSelector =
        await customPaymasterContract.read.i_sponsoredFunctionSelector();
      // Derive the selector from Counter's ABI, independent of the module's hardcoded signature
      const incByAbiItem = getAbiItem({
        abi: counterContract.abi,
        name: "incBy",
      });
      const expectedSelector = toFunctionSelector(incByAbiItem);

      assert.equal(sponsoredFunctionSelector, expectedSelector);
    });
  });

  describe("UserOperations", async () => {
    it("should fund the paymaster's deposit on the EntryPoint", async () => {
      const { mockEntryPointContract, customPaymasterContract } =
        await networkHelpers.loadFixture(deployCustomPaymaster);

      const amount = parseEther("1");
      // BasePaymaster.deposit() forwards the value to entryPoint.depositTo(paymaster)
      await customPaymasterContract.write.deposit({ value: amount });

      assert.equal(await customPaymasterContract.read.getDeposit(), amount);
      assert.equal(
        await mockEntryPointContract.read.balanceOf([
          customPaymasterContract.address,
        ]),
        amount,
      );
    });
  });
});
