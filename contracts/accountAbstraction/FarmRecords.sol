// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

contract FarmRecords {
    error FarmRecords__AlreadyRecorded(bytes32 recordId);

    struct Record {
        bytes32 canonicalHash;
        uint64 recordedAt;
    }

    mapping(address => mapping(bytes32 => Record)) private userToCanonicalHash;

    function record(bytes32 recordId, bytes32 canonicalHash) external {
        if (userToCanonicalHash[msg.sender][recordId].recordedAt != 0) {
            revert FarmRecords__AlreadyRecorded(recordId);
        }

        userToCanonicalHash[msg.sender][recordId] = Record({
            canonicalHash: canonicalHash,
            recordedAt: uint64(block.timestamp)
        });
    }

    function verifyRecord(
        address user,
        bytes32 recordId,
        bytes32 canonicalHash
    ) external view returns (bool) {
        Record memory storedRecord = userToCanonicalHash[user][recordId];

        return
            storedRecord.recordedAt != 0 &&
            storedRecord.canonicalHash == canonicalHash;
    }
}
