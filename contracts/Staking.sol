// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";

interface IERC721WithBurning is IERC721 {
    function burn(uint256 tokenId) external;
}

contract DynamicStaking {
    address s_NFTContractAddress;

    constructor(address _NFTContractAddress) {
        s_NFTContractAddress = _NFTContractAddress;
    }

    function redeemMyNFTCoupon(uint tokenId) external {
        address currentSmartContract = address(this);
        IERC721WithBurning redeemer = IERC721WithBurning(s_NFTContractAddress);
        if (redeemer.getApproved(tokenId) != currentSmartContract) revert();

        redeemer.transferFrom(msg.sender, currentSmartContract, tokenId);
        redeemer.burn(tokenId);
    }
}
