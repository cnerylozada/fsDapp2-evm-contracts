// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {ERC721Burnable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Burnable.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {Utils} from "../Utils.sol";

contract NFTOnChain is
    ERC721,
    ERC721URIStorage,
    ERC721Burnable,
    ERC721Enumerable
{
    error NotAllowedToClaim(string reason);

    bytes32 private immutable i_merkleRoot;

    uint256 private _nextTokenId;
    mapping(address => bool) s_userToHasNFT;
    address immutable i_dbAddress;

    constructor(
        bytes32 _merkleRoot,
        address _dbAddress
    ) ERC721("DiscountCoupon", "DC") {
        i_merkleRoot = _merkleRoot;
        i_dbAddress = _dbAddress;
    }

    function claimNFT(
        bytes32[] memory _proof,
        Utils.User memory _user
    ) external {
        bool hasNFT = s_userToHasNFT[_user.walletAddress];
        bool isPresentInList = Utils.isUserInList(_proof, i_merkleRoot, _user);

        if (!isPresentInList || hasNFT)
            revert NotAllowedToClaim("Not allowed to claim");

        s_userToHasNFT[_user.walletAddress] = true;

        uint256 tokenId = _nextTokenId++;
        _safeMint(_user.walletAddress, tokenId);
        _setTokenURI(tokenId, Utils.getTokenURI(tokenId, _user.chainId));
    }

    function tokenURI(
        uint256 tokenId
    ) public view override(ERC721, ERC721URIStorage) returns (string memory) {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(
        bytes4 interfaceId
    )
        public
        view
        override(ERC721, ERC721Enumerable, ERC721URIStorage)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }

    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override(ERC721, ERC721Enumerable) returns (address) {
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(
        address account,
        uint128 value
    ) internal override(ERC721, ERC721Enumerable) {
        super._increaseBalance(account, value);
    }

    function getMerkleRoot() external view returns (bytes32) {
        return i_merkleRoot;
    }

    function getDBAddress() external view returns (address) {
        return i_dbAddress;
    }

    function getMockUser(
        Utils.User memory _user
    ) external pure returns (Utils.User memory) {
        return _user;
    }
}
