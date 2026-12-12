// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import {BasePaymaster} from "@account-abstraction/contracts/core/BasePaymaster.sol";
import {IEntryPoint} from "@account-abstraction/contracts/interfaces/IEntryPoint.sol";
import {PackedUserOperation} from "@account-abstraction/contracts/interfaces/PackedUserOperation.sol";

contract CustomPaymaster is BasePaymaster {
    address public immutable i_sponsoredContract;
    bytes4 public immutable i_sponsoredFunctionSelector;

    uint256 public immutable i_maxSponsoredUsers;
    uint256 public immutable i_maxSponsoredCallsPerUser;

    constructor(
        IEntryPoint _entryPoint,
        address _sponsoredContract,
        bytes4 _sponsoredFunctionSelector,
        uint256 _maxSponsoredUser,
        uint256 _maxSponsoredCallsPerUser
    ) BasePaymaster(_entryPoint) {
        i_sponsoredContract = _sponsoredContract;
        i_sponsoredFunctionSelector = _sponsoredFunctionSelector;
        i_maxSponsoredUsers = _maxSponsoredUser;
        i_maxSponsoredCallsPerUser = _maxSponsoredCallsPerUser;
    }

    function _validatePaymasterUserOp(
        PackedUserOperation calldata userOperation,
        bytes32 userOpHash,
        uint256 maxCost
    )
        internal
        virtual
        override
        returns (bytes memory context, uint256 validationData)
    {
        address smartAccount = userOperation.sender;

        context = abi.encode(smartAccount);
        validationData = 0;
    }

    // Required: BasePaymaster's default _postOp reverts when validation returns a context.
    // Empty for now; per-user sponsorship policies will be tracked here.
    function _postOp(
        PostOpMode,
        bytes calldata,
        uint256,
        uint256
    ) internal virtual override {}
}
