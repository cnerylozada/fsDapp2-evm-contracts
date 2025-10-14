// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockCollateral is ERC20 {
    constructor(address _recipient) ERC20("MockCollateral", "MC") {
        _mint(_recipient, 3 * 10 ** decimals());
    }
}
