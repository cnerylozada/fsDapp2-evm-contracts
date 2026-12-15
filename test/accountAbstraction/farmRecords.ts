import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { keccak256, stringToBytes, zeroHash } from "viem";
import FarmRecordsModule from "../../ignition/modules/accountAbstraction/farmRecords.js";
import { ignition, networkHelpers, viem } from "./fixtures.js";

const deployFarmRecords = async () => {
  // userA and userB are two different users writing records
  const [userA, userB] = await viem.getWalletClients();
  const { farmRecordsContract } = await ignition.deploy(FarmRecordsModule);

  return { farmRecordsContract, userA, userB };
};

// The canonical input is the exact JSON string; any change (even key order or spacing) changes the hash
const canonicalInput =
  '{"table":"posts","row":{"id":"5f76d56b-ef73-49a5-8781-fa96697a6676","title":"the king lucciano","content":"some description"}}';
// The same row with a tampered title
const tamperedInput =
  '{"table":"posts","row":{"id":"5f76d56b-ef73-49a5-8781-fa96697a6676","title":"the fake king","content":"some description"}}';

// The record is identified by the row id
const recordId = keccak256(stringToBytes("5f76d56b-ef73-49a5-8781-fa96697a6676"));
const canonicalHash = keccak256(stringToBytes(canonicalInput));
const otherCanonicalHash = keccak256(stringToBytes(tamperedInput));

describe("FarmRecords", () => {
  it("should hash the canonical input to the expected hash", () => {
    assert.equal(
      canonicalHash,
      "0xef28e23fb63377a2befa08921c982ce30927c7daeeb406d36066cedf9f1561b5",
    );
  });

  it("should verify the record of the caller", async () => {
    const { farmRecordsContract, userA } =
      await networkHelpers.loadFixture(deployFarmRecords);

    await farmRecordsContract.write.record([recordId, canonicalHash], {
      account: userA.account,
    });

    assert.equal(
      await farmRecordsContract.read.verifyRecord([
        userA.account.address,
        recordId,
        canonicalHash,
      ]),
      true,
    );
    assert.equal(
      await farmRecordsContract.read.verifyRecord([
        userA.account.address,
        recordId,
        otherCanonicalHash,
      ]),
      false,
    );
  });

  it("should reject overwriting an existing record", async () => {
    const { farmRecordsContract, userA } =
      await networkHelpers.loadFixture(deployFarmRecords);

    await farmRecordsContract.write.record([recordId, canonicalHash], {
      account: userA.account,
    });

    await assert.rejects(
      farmRecordsContract.write.record([recordId, otherCanonicalHash], {
        account: userA.account,
      }),
    );
    assert.equal(
      await farmRecordsContract.read.verifyRecord([
        userA.account.address,
        recordId,
        canonicalHash,
      ]),
      true,
    );
  });

  it("should not let another user touch a record", async () => {
    const { farmRecordsContract, userA, userB } =
      await networkHelpers.loadFixture(deployFarmRecords);

    await farmRecordsContract.write.record([recordId, canonicalHash], {
      account: userA.account,
    });
    await farmRecordsContract.write.record([recordId, otherCanonicalHash], {
      account: userB.account,
    });

    // Same recordId, but each user keeps their own record
    assert.equal(
      await farmRecordsContract.read.verifyRecord([
        userA.account.address,
        recordId,
        canonicalHash,
      ]),
      true,
    );
    assert.equal(
      await farmRecordsContract.read.verifyRecord([
        userB.account.address,
        recordId,
        otherCanonicalHash,
      ]),
      true,
    );
  });

  it("should not verify a record that was never recorded", async () => {
    const { farmRecordsContract, userA } =
      await networkHelpers.loadFixture(deployFarmRecords);

    // An empty slot holds a zero hash, so the zero hash must not verify
    assert.equal(
      await farmRecordsContract.read.verifyRecord([
        userA.account.address,
        recordId,
        zeroHash,
      ]),
      false,
    );
  });
});
