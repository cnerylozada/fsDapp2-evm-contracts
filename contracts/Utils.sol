// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

library Utils {
    using Strings for uint256;

    function isAddressInList(
        bytes32[] memory _proof,
        bytes32 _merkleRoot,
        address _walletAddress
    ) internal pure returns (bool) {
        bytes32 leaf = keccak256(abi.encodePacked(_walletAddress));
        return MerkleProof.verify(_proof, _merkleRoot, leaf);
    }

    struct User {
        address walletAddress;
        uint256 chainId;
    }

    function isUserInList(
        bytes32[] memory _proof,
        bytes32 _merkleRoot,
        User memory _user
    ) internal pure returns (bool) {
        bytes32 leaf = keccak256(
            abi.encode(_user.walletAddress, _user.chainId)
        );
        return MerkleProof.verify(_proof, _merkleRoot, leaf);
    }

    function getTicketState(
        uint tokenId
    ) internal pure returns (string memory, string memory, uint) {
        string memory defaultClass = "Bronze";
        string memory defaultColor = "#CD7F32";
        uint defaultDiscount = 10;

        if (tokenId > 0) {
            if (tokenId % 5 == 0) return ("Gold", "#FFD700", 30);
            if (tokenId % 3 == 0) return ("Silver", "#C0C0C0", 20);
        }
        return (defaultClass, defaultColor, defaultDiscount);
    }

    function getTicketImage(
        string memory color
    ) internal pure returns (string memory) {
        string memory dataURI = string.concat(
            '<svg fill="',
            color,
            '" viewBox="0 0 122.88 122.88" xmlns="http://www.w3.org/2000/svg" xmlns:v="https://vecta.io/nano"><path d="M1.04 79.96L64.7 16.3c.55.07 1.13-.1 1.55-.52s.6-1 .52-1.55L79.96 1.04a3.58 3.58 0 0 1 5.05 0l10.43 10.44a11.605 11.605 0 0 0 1.7 14.26c3.87 3.87 9.79 4.43 14.26 1.7l10.43 10.43a3.58 3.58 0 0 1 0 5.05l-13.19 13.19c-.55-.07-1.12.1-1.55.52-.42.42-.6 1-.52 1.55l-63.65 63.65a3.58 3.58 0 0 1-5.05 0L27.5 111.47a11.62 11.62 0 0 0-1.48-14.6c-3.97-3.97-10.09-4.46-14.6-1.48L1.04 85.01a3.58 3.58 0 0 1 0-5.05m101.23-28.15c.72-.72 1.89-.72 2.61 0s.72 1.89 0 2.61-1.89.72-2.61 0-.72-1.89 0-2.61m-4.83-4.83c.72-.72 1.89-.72 2.61 0s.72 1.89 0 2.61-1.89.72-2.61 0-.72-1.89 0-2.61m-4.83-4.83c.72-.72 1.89-.72 2.61 0s.72 1.89 0 2.61-1.89.72-2.61 0-.72-1.89 0-2.61m-4.83-4.83c.72-.72 1.89-.72 2.61 0s.72 1.89 0 2.61-1.89.72-2.61 0-.72-1.89 0-2.61m-4.83-4.83c.72-.72 1.89-.72 2.61 0s.72 1.89 0 2.61-1.89.72-2.61 0-.72-1.89 0-2.61m-4.83-4.83c.72-.72 1.89-.72 2.61 0s.72 1.89 0 2.61-1.89.72-2.61 0-.72-1.89 0-2.61m-4.83-4.83c.72-.72 1.89-.72 2.61 0s.72 1.89 0 2.61-1.89.72-2.61 0-.72-1.89 0-2.61M68.46 18c.72-.72 1.89-.72 2.61 0s.72 1.89 0 2.61-1.89.72-2.61 0-.72-1.89 0-2.61M25.45 74.91l39.38-39.38a4.177 4.177 0 0 1 5.89 0l18.1 18.1a4.177 4.177 0 0 1 0 5.89L49.44 98.9a4.177 4.177 0 0 1-5.89 0l-18.1-18.1a4.177 4.177 0 0 1 0-5.89" fill-rule="evenodd"/></svg>'
        );
        return
            string.concat(
                "data:image/svg+xml;base64,",
                Base64.encode(bytes(dataURI))
            );
    }

    function getTokenURI(
        uint _tokenId,
        uint _chainId
    ) internal pure returns (string memory) {
        (string memory class, string memory color, uint discount) = Utils
            .getTicketState(_tokenId);

        string memory metadata = string.concat(
            '{"name": "Discount coupon", "description": "Use me in staking!", "image": "',
            Utils.getTicketImage(color),
            '", "attributes": [{"type": "Class", "value": "',
            class,
            '"}, {"type": "Discount", "value": ',
            discount.toString(),
            '}, {"type": "Origin", "value": ',
            _chainId.toString(),
            "}]}"
        );

        return
            string.concat(
                "data:application/json;base64,",
                Base64.encode(bytes(metadata))
            );
    }
}
