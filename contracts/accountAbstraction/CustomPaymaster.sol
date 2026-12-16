// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import {BasePaymaster} from "@account-abstraction/contracts/core/BasePaymaster.sol";
import {IEntryPoint} from "@account-abstraction/contracts/interfaces/IEntryPoint.sol";
import {PackedUserOperation} from "@account-abstraction/contracts/interfaces/PackedUserOperation.sol";

/// @title CustomPaymaster
/// @notice Sponsors gas for registered smart accounts calling one function on one contract.
/// @dev ERC-4337 v0.7 paymaster. The owner (deployer) registers accounts and funds the deposit
/// on the EntryPoint. Limits the number of users and the number of sponsored calls per user.
// Version 1.2: change this number before each deploy so the bytecode (and Etherscan verification) is unique.
contract CustomPaymaster is BasePaymaster {
    error CustomPaymaster__NotAnExecuteCall(bytes4 receivedSelector);
    error CustomPaymaster__AccountAlreadyRegistered(address account);
    error CustomPaymaster__AccountNotRegistered(address account);
    error CustomPaymaster__ContractNotSponsored(address requestedContract);
    error CustomPaymaster__ETHTransferNotSponsored(uint256 requestedEthValue);
    error CustomPaymaster__FunctionNotSponsored(
        bytes4 requestedFunctionSelector
    );
    error CustomPaymaster__SponsoredUsersLimitReached();
    error CustomPaymaster__SponsoredCallsLimitReached();

    /// @dev Selector of the smart account's execute(target, value, data). Defined here because
    /// v0.7 BaseAccount has no execute; SimpleAccount and thirdweb's account use this signature.
    bytes4 private constant EXECUTE_SELECTOR =
        bytes4(keccak256("execute(address,uint256,bytes)"));

    address public immutable i_sponsoredContract;
    bytes4 public immutable i_sponsoredFunctionSelector;

    uint256 public immutable i_maxSponsoredUsers;
    uint256 public immutable i_maxSponsoredCallsPerUser;

    uint256 public s_numberOfUsers;
    mapping(address => bool) public s_accountToIsRegistered;
    mapping(address => uint256) public s_accountToNumberOfCalls;

    /// @param _entryPoint The ERC-4337 EntryPoint v0.7 this paymaster works with.
    /// @param _sponsoredContract The only contract whose calls are sponsored.
    /// @param _sponsoredFunctionSelector The only function selector on that contract that is sponsored.
    /// @param _maxSponsoredUser Maximum number of smart accounts that can be registered.
    /// @param _maxSponsoredCallsPerUser Maximum number of sponsored calls per smart account.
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

    /// @notice Adds a smart account as a sponsored member.
    /// @dev Only the owner (the backend's wallet). The account can be counterfactual (not yet deployed).
    /// @param account The smart account address to sponsor.
    function registerAccount(address account) external onlyOwner {
        if (s_numberOfUsers == i_maxSponsoredUsers) {
            revert CustomPaymaster__SponsoredUsersLimitReached();
        }

        bool isRegistered = s_accountToIsRegistered[account];
        if (isRegistered) {
            revert CustomPaymaster__AccountAlreadyRegistered(account);
        }
        s_accountToIsRegistered[account] = true;
        s_numberOfUsers += 1;
    }

    /// @dev Called by the EntryPoint before the operation runs. Reverts unless the operation is
    /// execute(sponsoredContract, 0, sponsoredFunction(...)) from a registered account under its call limit.
    /// Returns the sender as context so _postOp can count the call.
    function _validatePaymasterUserOp(
        PackedUserOperation calldata userOperation,
        bytes32,
        uint256
    )
        internal
        virtual
        override
        returns (bytes memory context, uint256 validationData)
    {
        // Only sponsor the smart account's execute(target, value, data); executeBatch and others are rejected
        bytes4 smartAccountFunctionSelector = bytes4(
            userOperation.callData[:4]
        );
        if (smartAccountFunctionSelector != EXECUTE_SELECTOR) {
            revert CustomPaymaster__NotAnExecuteCall(
                smartAccountFunctionSelector
            );
        }

        // callData is the smart account's execute(target, value, data) call; skip its 4-byte selector
        (
            address requestedContract,
            uint256 requestedEthValue,
            bytes memory innerCallData
        ) = abi.decode(userOperation.callData[4:], (address, uint256, bytes));

        if (requestedContract != i_sponsoredContract) {
            revert CustomPaymaster__ContractNotSponsored(requestedContract);
        }
        if (requestedEthValue > 0) {
            revert CustomPaymaster__ETHTransferNotSponsored(requestedEthValue);
        }

        bytes4 requestedFunctionSelector = innerCallData.length >= 4
            ? bytes4(innerCallData)
            : bytes4("");
        if (requestedFunctionSelector != i_sponsoredFunctionSelector) {
            revert CustomPaymaster__FunctionNotSponsored(
                requestedFunctionSelector
            );
        }

        address smartAccount = userOperation.sender;

        bool isRegistered = s_accountToIsRegistered[smartAccount];
        if (!isRegistered) {
            revert CustomPaymaster__AccountNotRegistered(smartAccount);
        }

        if (
            s_accountToNumberOfCalls[smartAccount] == i_maxSponsoredCallsPerUser
        ) {
            revert CustomPaymaster__SponsoredCallsLimitReached();
        }

        context = abi.encode(smartAccount);
        validationData = 0;
    }

    /// @dev Required: BasePaymaster's default _postOp reverts when validation returns a context.
    /// Runs after the sponsored call and counts it toward the account's call limit.
    function _postOp(
        PostOpMode,
        bytes calldata context,
        uint256,
        uint256
    ) internal virtual override {
        address sponsoredSmartAccount = abi.decode(context, (address));

        s_accountToNumberOfCalls[sponsoredSmartAccount] += 1;
    }
}
