import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  encodeFunctionData,
  getAbiItem,
  getAddress,
  parseEther,
  toFunctionSelector,
} from "viem";
import { deployCustomPaymaster, networkHelpers } from "./fixtures.js";
import {
  buildUserOperation,
  getSmartAccountAddress,
  signUserOperation,
  simpleAccountAbi,
} from "./userOperationHelpers.js";

describe("CustomPaymaster", async () => {
  describe("Deployment", async () => {
    it("should set the EntryPoint, sponsored contract and incBy selector from constructor args", async () => {
      const {
        counterContract,
        mockEntryPointContract,
        customPaymasterContract,
        deployer,
      } = await networkHelpers.loadFixture(deployCustomPaymaster);

      assert.equal(
        await customPaymasterContract.read.owner(),
        getAddress(deployer.account.address),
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

  describe("First UserOperation", async () => {
    it("should reject the userOperation of a smart account that is not registered", async () => {
      const {
        counterContract,
        mockEntryPointContract,
        mockSimpleAccountFactoryContract,
        customPaymasterContract,
        bundler,
        userA,
        publicClient,
      } = await networkHelpers.loadFixture(deployCustomPaymaster);

      await mockEntryPointContract.write.depositTo(
        [customPaymasterContract.address],
        { value: parseEther("1") },
      );

      // The deployer never registers userA's smart account
      const userOperation = await buildUserOperation({
        publicClient,
        entryPoint: mockEntryPointContract.address,
        factory: mockSimpleAccountFactoryContract.address,
        paymaster: customPaymasterContract.address,
        owner: userA.account.address,
        target: counterContract.address,
        data: encodeFunctionData({
          abi: counterContract.abi,
          functionName: "incBy",
          args: [1n],
        }),
      });
      const signedUserOperation = await signUserOperation({
        publicClient,
        walletClient: userA,
        entryPoint: mockEntryPointContract.address,
        userOperation,
      });

      await assert.rejects(
        mockEntryPointContract.write.handleOps(
          [[signedUserOperation], bundler.account.address],
          { account: bundler.account },
        ),
      );
    });

    it("should deploy the user's smart account and call incBy, paid by the paymaster", async () => {
      const {
        counterContract,
        mockEntryPointContract,
        mockSimpleAccountFactoryContract,
        customPaymasterContract,
        bundler,
        userA,
        publicClient,
      } = await networkHelpers.loadFixture(deployCustomPaymaster);

      // 1. The deployer funds the paymaster's deposit on the EntryPoint
      await mockEntryPointContract.write.depositTo(
        [customPaymasterContract.address],
        { value: parseEther("1") },
      );
      const depositBefore = await mockEntryPointContract.read.balanceOf([
        customPaymasterContract.address,
      ]);
      // CounterModule already calls incBy(5) on deploy
      const countBefore = await counterContract.read.count();

      // 2. The user only signs, so their ETH balance must not change
      const userBalanceBefore = await publicClient.getBalance({
        address: userA.account.address,
      });
      // 3. Counterfactual address of the smart account (not deployed yet)
      const userSmartAccount = await getSmartAccountAddress(
        publicClient,
        mockSimpleAccountFactoryContract.address,
        userA.account.address,
      );
      assert.equal(await publicClient.getCode({ address: userSmartAccount }), undefined);

      // 4. The deployer (paymaster owner) registers the smart account as a sponsored member
      await customPaymasterContract.write.registerAccount([userSmartAccount]);

      // 5. Build the userOperation: smart account calls counter.incBy(1).
      // First userOperation of this account, so it carries the initCode that deploys it
      const userOperation = await buildUserOperation({
        publicClient,
        entryPoint: mockEntryPointContract.address,
        factory: mockSimpleAccountFactoryContract.address,
        paymaster: customPaymasterContract.address,
        owner: userA.account.address,
        target: counterContract.address,
        data: encodeFunctionData({
          abi: counterContract.abi,
          functionName: "incBy",
          args: [1n],
        }),
      });
      assert.notEqual(userOperation.initCode, "0x");

      // 6. The user signs it
      const signedUserOperation = await signUserOperation({
        publicClient,
        walletClient: userA,
        entryPoint: mockEntryPointContract.address,
        userOperation,
      });

      // 7. The bundler submits the op and is the beneficiary of the gas refund
      await mockEntryPointContract.write.handleOps(
        [[signedUserOperation], bundler.account.address],
        { account: bundler.account },
      );

      // 8. The account exists and the user is its owner (admin)
      assert.notEqual(
        await publicClient.getCode({ address: userSmartAccount }),
        undefined,
      );
      const accountOwner = await publicClient.readContract({
        address: userSmartAccount,
        abi: simpleAccountAbi,
        functionName: "owner",
      });
      assert.equal(getAddress(accountOwner), getAddress(userA.account.address));

      // The sponsored call went through
      assert.equal(await counterContract.read.count(), countBefore + 1n);

      // Neither the user nor their smart account paid anything
      assert.equal(
        await publicClient.getBalance({ address: userA.account.address }),
        userBalanceBefore,
      );
      assert.equal(await publicClient.getBalance({ address: userSmartAccount }), 0n);

      // The paymaster's deposit paid for the whole operation
      const depositAfter = await mockEntryPointContract.read.balanceOf([
        customPaymasterContract.address,
      ]);
      assert.equal(depositAfter < depositBefore, true);
    });
  });
});
