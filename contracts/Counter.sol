// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

contract Counter {
  uint public count;

  event Increment(uint by);
  event Decrement(uint by);

  function inc() public {
    count++;
    emit Increment(1);
  }

  function incBy(uint by) public {
    require(by > 0, "incBy: increment should be positive");
    count += by;
    emit Increment(by);
  }

  function decBy(uint by) public {
    require(by > 0, "decBy: decrement should be positive");
    require(by <= count, "decBy: decrement exceeds count");
    count -= by;
    emit Decrement(by);
  }
}
