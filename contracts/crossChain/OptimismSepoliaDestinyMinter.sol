// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import {CCIPReceiver} from "@chainlink/contracts-ccip/contracts/applications/CCIPReceiver.sol";
import {Client} from "@chainlink/contracts-ccip/contracts/libraries/Client.sol";
import {Utils} from "../Utils.sol";

interface INFTOnChain {
    function getDBAddress() external view returns (address);
}

contract OptimismSepoliaDestinyMinter is CCIPReceiver {
    address constant c_router = 0x114A20A10b43D4115e5aeef7345a1A71d2a60C57;
    event MessageReceived(
        bytes32 indexed messageId,
        uint64 indexed sourceChainSelector,
        address sender
    );

    INFTOnChain immutable i_NFTOnChain;

    constructor(address _NFTOnChainAddress) CCIPReceiver(c_router) {
        i_NFTOnChain = INFTOnChain(_NFTOnChainAddress);
    }

    function getNFTOnChainAddress() external view returns (address) {
        return address(i_NFTOnChain);
    }

    function _ccipReceive(
        Client.Any2EVMMessage memory any2EvmMessage
    ) internal override {
        (bool success, ) = address(i_NFTOnChain).call(any2EvmMessage.data);
        if (!success) revert();

        address sender = abi.decode(any2EvmMessage.sender, (address));
        emit MessageReceived(
            any2EvmMessage.messageId,
            any2EvmMessage.sourceChainSelector,
            sender
        );
    }

    function getDBAddressByRawCalling() external view returns (address) {
        bytes memory message = abi.encodeWithSignature("getDBAddress()");
        (bool success, bytes memory result) = address(i_NFTOnChain).staticcall(
            message
        );
        if (!success) revert();
        return abi.decode(result, (address));
    }

    function getMockUserByRawCalling(
        Utils.User memory _user
    ) external view returns (Utils.User memory) {
        bytes memory functionToCall = abi.encodeWithSignature(
            "getMockUser((address,uint256))",
            _user.walletAddress,
            _user.chainId
        );
        (bool success, bytes memory result) = address(i_NFTOnChain).staticcall(
            functionToCall
        );
        if (!success) revert();
        return abi.decode(result, (Utils.User));
    }

    function getDBAddressByInterface() external view returns (address) {
        return i_NFTOnChain.getDBAddress();
    }
}
