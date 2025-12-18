// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@chainlink/contracts/src/v0.8/shared/mocks/MockV3Aggregator.sol";

contract MockV3AggregatorWrapper is MockV3Aggregator {
    constructor(
        uint8 decimals,
        int256 initialAnswer
    ) MockV3Aggregator(decimals, initialAnswer) {}
}
