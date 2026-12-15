import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodeFunctionData, parseEther } from "viem";
import { deployCustomPaymaster, networkHelpers } from "./fixtures.js";
import {
  buildUserOperation,
  getSmartAccountAddress,
  signUserOperation,
} from "./userOperationHelpers.js";

type Fixture = Awaited<ReturnType<typeof deployCustomPaymaster>>;

// The deployer (paymaster owner) registers the user's smart account as a sponsored member
const registerSmartAccount = async (
  { mockSimpleAccountFactoryContract, customPaymasterContract, publicClient }: Fixture,
  user: Fixture["userA"],
) => {
  const userSmartAccount = await getSmartAccountAddress(
    publicClient,
    mockSimpleAccountFactoryContract.address,
    user.account.address,
  );
  return customPaymasterContract.write.registerAccount([userSmartAccount]);
};

// Builds, signs and submits a userOperation where the signer's smart account calls incBy(1)
const sendIncByUserOperation = async (
  {
    counterContract,
    mockEntryPointContract,
    mockSimpleAccountFactoryContract,
    customPaymasterContract,
    bundler,
    publicClient,
  }: Fixture,
  signer: Fixture["userA"],
) => {
  const userOperation = await buildUserOperation({
    publicClient,
    entryPoint: mockEntryPointContract.address,
    factory: mockSimpleAccountFactoryContract.address,
    paymaster: customPaymasterContract.address,
    owner: signer.account.address,
    target: counterContract.address,
    data: encodeFunctionData({
      abi: counterContract.abi,
      functionName: "incBy",
      args: [1n],
    }),
  });

  const signedUserOperation = await signUserOperation({
    publicClient,
    walletClient: signer,
    entryPoint: mockEntryPointContract.address,
    userOperation,
  });

  return mockEntryPointContract.write.handleOps(
    [[signedUserOperation], bundler.account.address],
    { account: bundler.account },
  );
};

describe("CustomPaymaster policies", async () => {
  describe("Sponsored function", async () => {
    it("should reject a userOperation that calls decBy instead of incBy", async () => {
      const fixture = await networkHelpers.loadFixture(deployCustomPaymaster);
      const {
        counterContract,
        mockEntryPointContract,
        mockSimpleAccountFactoryContract,
        customPaymasterContract,
        bundler,
        userA,
        publicClient,
      } = fixture;

      await mockEntryPointContract.write.depositTo(
        [customPaymasterContract.address],
        { value: parseEther("1") },
      );
      await registerSmartAccount(fixture, userA);

      // The user's smart account calls counter.decBy(1), which is not sponsored
      const userOperation = await buildUserOperation({
        publicClient,
        entryPoint: mockEntryPointContract.address,
        factory: mockSimpleAccountFactoryContract.address,
        paymaster: customPaymasterContract.address,
        owner: userA.account.address,
        target: counterContract.address,
        data: encodeFunctionData({
          abi: counterContract.abi,
          functionName: "decBy",
          args: [1n],
        }),
      });

      const signedUserOperation = await signUserOperation({
        publicClient,
        walletClient: userA,
        entryPoint: mockEntryPointContract.address,
        userOperation,
      });

      // The paymaster rejects it, so handleOps reverts
      await assert.rejects(
        mockEntryPointContract.write.handleOps(
          [[signedUserOperation], bundler.account.address],
          { account: bundler.account },
        ),
      );
    });
  });

  describe("Sponsored calls per user", async () => {
    it("should reject the incBy userOperation after the user reaches the max sponsored calls", async () => {
      const fixture = await networkHelpers.loadFixture(deployCustomPaymaster);
      const { mockEntryPointContract, customPaymasterContract, userA } = fixture;

      await mockEntryPointContract.write.depositTo(
        [customPaymasterContract.address],
        { value: parseEther("1") },
      );
      await registerSmartAccount(fixture, userA);

      // Use up all the sponsored calls of the user
      const maxSponsoredCallsPerUser =
        await customPaymasterContract.read.i_maxSponsoredCallsPerUser();
      for (let i = 0n; i < maxSponsoredCallsPerUser; i++) {
        await sendIncByUserOperation(fixture, userA);
      }

      // One more incBy is no longer sponsored
      await assert.rejects(sendIncByUserOperation(fixture, userA));
    });
  });

  describe("Sponsored users", async () => {
    it("should reject registering a new user after the max sponsored users is reached", async () => {
      const fixture = await networkHelpers.loadFixture(deployCustomPaymaster);
      const { userA, userB, userC } = fixture;

      // The module allows 2 sponsored users: userA and userB fill both slots
      await registerSmartAccount(fixture, userA);
      await registerSmartAccount(fixture, userB);

      // userC can no longer be registered
      await assert.rejects(registerSmartAccount(fixture, userC));
    });
  });
});
