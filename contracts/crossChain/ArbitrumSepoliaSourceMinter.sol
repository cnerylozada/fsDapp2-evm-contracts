// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import {IRouterClient} from "@chainlink/contracts-ccip/contracts/interfaces/IRouterClient.sol";
import {Client} from "@chainlink/contracts-ccip/contracts/libraries/Client.sol";
import {LinkTokenInterface} from "@chainlink/contracts/src/v0.8/shared/interfaces/LinkTokenInterface.sol";
import {Utils} from "../Utils.sol";

contract ArbitrumSepoliaSourceMinter {
    error NotAllowedToClaim(string reason);

    IRouterClient immutable i_router =
        IRouterClient(0x2a9C5afB0d0e4BAb2BCdaE109EC4b0c4Be15a165);
    LinkTokenInterface immutable i_linkToken =
        LinkTokenInterface(0xb1D4538B4571d411F07960EF2838Ce337FE1E80E);
    uint64 constant i_opSepoliaChainSelector = 5224473277236331295;
    address immutable i_receiver;
    bytes32 private immutable i_merkleRoot;

    event MessageSent(
        bytes32 indexed messageId,
        uint64 indexed destinationChainSelector,
        address receiver,
        address feeToken,
        uint256 fees
    );

    constructor(address _receiver, bytes32 _merkleRoot) {
        i_receiver = _receiver;
        i_merkleRoot = _merkleRoot;
    }

    function getMessage(
        bytes32[] memory _proof,
        Utils.User memory _user
    ) internal view returns (Client.EVM2AnyMessage memory) {
        return
            Client.EVM2AnyMessage({
                receiver: abi.encode(i_receiver),
                data: abi.encodeWithSignature(
                    "claimNFT(bytes32[],(address,uint256))",
                    _proof,
                    _user.walletAddress,
                    _user.chainId
                ),
                tokenAmounts: new Client.EVMTokenAmount[](0),
                extraArgs: Client._argsToBytes(
                    Client.GenericExtraArgsV2({
                        gasLimit: 2_980_000,
                        allowOutOfOrderExecution: true
                    })
                ),
                feeToken: address(i_linkToken)
            });
    }

    function getFee(
        bytes32[] memory _proof,
        Utils.User memory _user
    ) external view returns (uint) {
        return
            i_router.getFee(
                i_opSepoliaChainSelector,
                getMessage(_proof, _user)
            );
    }

    function sendMessage(
        bytes32[] memory _proof,
        Utils.User memory _user
    ) external {
        bool isPresentInList = Utils.isUserInList(_proof, i_merkleRoot, _user);
        if (!isPresentInList) revert NotAllowedToClaim("Not allowed to claim");

        Client.EVM2AnyMessage memory evm2AnyMessage = getMessage(_proof, _user);

        uint256 fees = i_router.getFee(
            i_opSepoliaChainSelector,
            evm2AnyMessage
        );

        if (fees > i_linkToken.balanceOf(address(this))) revert();

        i_linkToken.approve(address(i_router), fees);

        bytes32 messageId = i_router.ccipSend(
            i_opSepoliaChainSelector,
            evm2AnyMessage
        );

        emit MessageSent(
            messageId,
            i_opSepoliaChainSelector,
            i_receiver,
            address(i_linkToken),
            fees
        );
    }
}
