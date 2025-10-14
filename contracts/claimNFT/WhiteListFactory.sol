// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;
import {Utils} from "../Utils.sol";
import {UsersDB} from "./UsersDB.sol";
import {NFTOnChain} from "./NFTOnChain.sol";
import {OptimismSepoliaDestinyMinter} from "../crossChain/OptimismSepoliaDestinyMinter.sol";

// author: cnerylozada
contract WhiteListFactory {
    struct Metadata {
        address database;
        address destinyMinter;
        address arbitrumSepoliaSourceMinter;
    }
    struct WhiteList {
        address ticketAddress;
        uint createdAt;
        Metadata metadata;
    }
    WhiteList[] s_createdContractList;

    function getCreatedContractList()
        external
        view
        returns (WhiteList[] memory)
    {
        return s_createdContractList;
    }

    event NewDestinyMinter(address indexed destinyMinter, bytes32 merkleRoot);

    function createWhiteList(
        Utils.User[] memory _users,
        bytes32 _merkleRoot
    ) external {
        UsersDB usersDb = new UsersDB(_users);
        NFTOnChain ticket = new NFTOnChain(_merkleRoot, address(usersDb));

        address ticketAddress = address(ticket);
        OptimismSepoliaDestinyMinter destinyMinter = new OptimismSepoliaDestinyMinter(
                ticketAddress
            );
        address destinyMinterAddress = address(destinyMinter);
        emit NewDestinyMinter(destinyMinterAddress, _merkleRoot);

        Metadata memory metadata = Metadata({
            database: address(usersDb),
            destinyMinter: destinyMinterAddress,
            arbitrumSepoliaSourceMinter: address(0)
        });

        WhiteList memory _whiteList = WhiteList({
            ticketAddress: ticketAddress,
            createdAt: block.timestamp,
            metadata: metadata
        });
        s_createdContractList.push(_whiteList);
    }

    function setSourceMinter(
        address _destinyMinter,
        address _arbitrumSourceMinter
    ) external {
        for (uint i = 0; i < s_createdContractList.length; i++) {
            if (
                s_createdContractList[i].metadata.destinyMinter ==
                _destinyMinter
            ) {
                s_createdContractList[i]
                    .metadata
                    .arbitrumSepoliaSourceMinter = _arbitrumSourceMinter;
            }
        }
    }
}
