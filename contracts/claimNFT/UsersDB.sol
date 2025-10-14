// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;
import {Utils} from "../Utils.sol";

contract UsersDB {
    Utils.User[] private s_users;

    constructor(Utils.User[] memory _users) {
        for (uint i = 0; i < _users.length; i++) s_users.push(_users[i]);
    }

    function getUsers() external view returns (Utils.User[] memory) {
        return s_users;
    }
}
