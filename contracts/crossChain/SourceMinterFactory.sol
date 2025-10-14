// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;
import {ArbitrumSepoliaSourceMinter} from "./ArbitrumSepoliaSourceMinter.sol";

contract SourceMinterFactory {
    event NewSourceMinter(address indexed sourceMinterAddress);

    function createSourceMinter(
        address _opSepoliaDestinyAddress,
        bytes32 _merkleRoot
    ) external {
        ArbitrumSepoliaSourceMinter sourceMinter = new ArbitrumSepoliaSourceMinter(
                _opSepoliaDestinyAddress,
                _merkleRoot
            );
        emit NewSourceMinter(address(sourceMinter));
    }
}
