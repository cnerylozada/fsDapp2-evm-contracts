// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

/// @title FarmRecords
/// @notice Stores a hash of off-chain farm data per user, so the data can be checked later.
/// @dev Write-once per [msg.sender][recordId]. No access gate: anyone can write under their own address.
/// Behind the paymaster, msg.sender is the user's smart account.
// Version 1.2: change this number before each deploy so the bytecode (and Etherscan verification) is unique.
contract FarmRecords {
    error FarmRecords__AlreadyRecorded(bytes32 recordId);
    error FarmRecords__EmptyHash();

    struct Record {
        bytes32 canonicalHash;
        uint64 recordedAt;
    }

    /// @notice Emitted when a user stores a record.
    /// @param user The address that stored the record.
    /// @param recordId keccak256 of the record's off-chain id.
    /// @param canonicalHash keccak256 of the exact JSON string.
    /// @param recordedAt Block timestamp when it was stored.
    event Recorded(
        address indexed user,
        bytes32 indexed recordId,
        bytes32 canonicalHash,
        uint64 recordedAt
    );

    mapping(address => mapping(bytes32 => Record)) private records;

    /// @notice Stores the hash of a record. Each user can write each recordId once.
    /// @param recordId keccak256 of the record's off-chain id.
    /// @param canonicalHash keccak256 of the exact JSON string. Must not be zero.
    function record(bytes32 recordId, bytes32 canonicalHash) external {
        if (canonicalHash == bytes32(0)) revert FarmRecords__EmptyHash();
        if (records[msg.sender][recordId].recordedAt != 0) {
            revert FarmRecords__AlreadyRecorded(recordId);
        }

        uint64 recordedAt = uint64(block.timestamp);
        records[msg.sender][recordId] = Record({
            canonicalHash: canonicalHash,
            recordedAt: uint64(block.timestamp)
        });

        emit Recorded(msg.sender, recordId, canonicalHash, recordedAt);
    }

    /// @notice Checks that a user stored this exact hash for this record.
    /// @param user The address that stored the record.
    /// @param recordId keccak256 of the record's off-chain id.
    /// @param canonicalHash keccak256 of the JSON string to check.
    /// @return True only if the record exists and its hash matches.
    function verifyRecord(
        address user,
        bytes32 recordId,
        bytes32 canonicalHash
    ) external view returns (bool) {
        Record memory storedRecord = records[user][recordId];
        return
            storedRecord.recordedAt != 0 &&
            storedRecord.canonicalHash == canonicalHash;
    }

    /// @notice Returns a user's stored record.
    /// @param user The address that stored the record.
    /// @param recordId keccak256 of the record's off-chain id.
    /// @return The stored hash and timestamp; both are zero if it was never recorded.
    function getRecord(
        address user,
        bytes32 recordId
    ) external view returns (Record memory) {
        return records[user][recordId];
    }

    /// @notice Checks whether a user has stored a record for this id.
    /// @param user The address to check.
    /// @param recordId keccak256 of the record's off-chain id.
    /// @return True if the record exists.
    function isRecorded(
        address user,
        bytes32 recordId
    ) external view returns (bool) {
        return records[user][recordId].recordedAt != 0;
    }
}
