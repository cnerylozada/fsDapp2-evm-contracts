// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Burnable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract Stablecoin is ERC20, ERC20Burnable, Ownable {
    error Stablecoin__ZeroOrNegativeAmount();
    error Stablecoin__InvalidAddress();
    error Stablecoin__NotEnoughBalance();

    constructor(
        address initialOwner
    ) ERC20("DSC LUCCI", "DSC1") Ownable(initialOwner) {}

    function mint(address to, uint256 amount) public onlyOwner {
        if (amount <= 0) revert Stablecoin__ZeroOrNegativeAmount();
        if (to == address(0)) revert Stablecoin__InvalidAddress();
        super._mint(to, amount);
    }

    function burn(uint256 value) public override onlyOwner {
        if (value <= 0) revert Stablecoin__ZeroOrNegativeAmount();
        if (balanceOf(msg.sender) < value)
            revert Stablecoin__NotEnoughBalance();
        super._burn(msg.sender, value);
    }
}
