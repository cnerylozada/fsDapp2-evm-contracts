// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import {Stablecoin} from "./Stablecoin.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {AggregatorV3Interface} from "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

contract DSCEngine {
    error DSCEngine__CollateralAndFeedLengthMismatch();
    error DSCEngine__ZeroOrNegativeAmount();
    error DSCEngine__InvalidCollateral();
    error DSCEngine__TransferError();
    error DSCEngine__NotEnoughBalance();
    error DSCEngine__UserHasNoDebt();
    error DSCEngine__BreakHealthFactor();
    error DSCEngine__NotSuitableForLiquidation();
    error DSCEngine__HealthFactorNotImproved();

    uint private constant FEED_PRECISION = 1e8;
    uint private constant HF_SCALING_FACTOR = 100;
    uint private constant MIN_COLLATERAL_RATIO = 150;
    uint private constant HEALTH_FACTOR = 1;
    uint private constant LIQUIDATION_MULTIPLIER = 120;

    Stablecoin immutable i_stablecoin;
    address[] private s_collateralList;
    mapping(address => address) s_collateralToPriceFeed;

    mapping(address => mapping(address => uint)) s_userToCollateralDeposits;
    mapping(address => uint) s_userToDSCMinted;

    modifier onlyPositiveAmount(uint _amount) {
        if (_amount <= 0) revert DSCEngine__ZeroOrNegativeAmount();
        _;
    }
    modifier onlyValidCollateral(address _address) {
        if (s_collateralToPriceFeed[_address] == address(0))
            revert DSCEngine__InvalidCollateral();
        _;
    }

    constructor(
        address _stablecoinAddress,
        address[] memory _collateralList,
        address[] memory _priceFeedAddressList
    ) {
        if (_collateralList.length != _priceFeedAddressList.length)
            revert DSCEngine__CollateralAndFeedLengthMismatch();
        for (uint i = 0; i < _collateralList.length; i++) {
            s_collateralList.push(_collateralList[i]);
            s_collateralToPriceFeed[_collateralList[i]] = _priceFeedAddressList[
                i
            ];
        }
        i_stablecoin = Stablecoin(_stablecoinAddress);
    }

    function depositCollateralAndMintDSC(
        address _collateralAddress,
        uint _collateralAmount,
        uint _amountToMint
    ) external {
        depositCollateral(_collateralAddress, _collateralAmount);
        mintDSC(_amountToMint);
    }

    function depositCollateral(
        address _collateralAddress,
        uint _amount
    )
        public
        onlyValidCollateral(_collateralAddress)
        onlyPositiveAmount(_amount)
    {
        address depositor = msg.sender;
        IERC20 collateralToken = IERC20(_collateralAddress);

        if (collateralToken.balanceOf(depositor) < _amount)
            revert DSCEngine__NotEnoughBalance();

        bool isSuccess = collateralToken.transferFrom(
            depositor,
            address(this),
            _amount
        );
        if (!isSuccess) revert DSCEngine__TransferError();

        s_userToCollateralDeposits[depositor][_collateralAddress] += _amount;
        //TODO: emit events
    }

    function mintDSC(uint _amount) public onlyPositiveAmount(_amount) {
        address borrower = msg.sender;
        uint totalCollateralDeposits = _getTotalCollateralDepositsInUSD(
            borrower
        );
        uint newTotalDSCMinted = s_userToDSCMinted[borrower] + _amount;

        if (
            _calculateHealthFactor(totalCollateralDeposits, newTotalDSCMinted) <
            HEALTH_FACTOR
        ) revert DSCEngine__BreakHealthFactor();

        i_stablecoin.mint(borrower, _amount);
        s_userToDSCMinted[borrower] += _amount;
        //TODO: emit events
    }

    function redeemCollateralForDSC(
        uint _amountToBurn,
        address _collateralAddress,
        uint _collateralAmount
    ) public {
        burnDSC(_amountToBurn);
        redeemCollateral(_collateralAddress, _collateralAmount);
    }

    function burnDSC(uint _amount) public onlyPositiveAmount(_amount) {
        address user = msg.sender;
        if (_amount > s_userToDSCMinted[user])
            revert DSCEngine__NotEnoughBalance();
        s_userToDSCMinted[user] -= _amount;

        bool isSuccess = i_stablecoin.transferFrom(
            user,
            address(this),
            _amount
        );
        if (!isSuccess) revert DSCEngine__TransferError();
        i_stablecoin.burn(_amount);
    }

    function redeemCollateral(
        address _collateralAddress,
        uint _amount
    )
        public
        onlyValidCollateral(_collateralAddress)
        onlyPositiveAmount(_amount)
    {
        address redeemer = msg.sender;
        uint collateralDeposits = s_userToCollateralDeposits[redeemer][
            _collateralAddress
        ];
        if (_amount > collateralDeposits) revert DSCEngine__NotEnoughBalance();

        uint totalCollateralDepositsInUSD = _getTotalCollateralDepositsInUSD(
            redeemer
        );
        uint amountToRedeemInUSD = _getCollateralInUSD(
            _collateralAddress,
            _amount
        );

        uint newTotalCollateralDepositsInUSD = totalCollateralDepositsInUSD -
            amountToRedeemInUSD;
        uint redeemerDSCDebt = s_userToDSCMinted[redeemer];
        if (
            redeemerDSCDebt != 0 &&
            _calculateHealthFactor(
                newTotalCollateralDepositsInUSD,
                redeemerDSCDebt
            ) <
            HEALTH_FACTOR
        ) revert DSCEngine__BreakHealthFactor();

        s_userToCollateralDeposits[redeemer][_collateralAddress] -= _amount;

        IERC20 collateralToken = IERC20(_collateralAddress);
        bool isSuccess = collateralToken.transfer(redeemer, _amount);
        if (!isSuccess) revert DSCEngine__TransferError();
    }

    function liquidate(
        address _borrower,
        address _collateralAddress,
        uint _debtToCover
    )
        public
        onlyValidCollateral(_collateralAddress)
        onlyPositiveAmount(_debtToCover)
    {
        uint totalCollateralDepositsInUSD = _getTotalCollateralDepositsInUSD(
            _borrower
        );
        uint borrowerDebt = s_userToDSCMinted[_borrower];

        uint initialHealthFactor = _calculateHealthFactor(
            totalCollateralDepositsInUSD,
            borrowerDebt
        );
        if (borrowerDebt != 0 && initialHealthFactor >= HEALTH_FACTOR)
            revert DSCEngine__NotSuitableForLiquidation();
        if (_debtToCover > borrowerDebt) revert DSCEngine__NotEnoughBalance();

        uint collateralAmountToLiquidator = (_debtToCover *
            LIQUIDATION_MULTIPLIER *
            FEED_PRECISION) /
            (_getChainlinkDataFeedLatestAnswer(
                s_collateralToPriceFeed[_collateralAddress]
            ) * HF_SCALING_FACTOR);

        if (
            collateralAmountToLiquidator >
            s_userToCollateralDeposits[_borrower][_collateralAddress]
        ) revert DSCEngine__NotEnoughBalance();

        uint finalHealthFactor = _calculateHealthFactor(
            totalCollateralDepositsInUSD -
                ((_debtToCover * LIQUIDATION_MULTIPLIER) / HF_SCALING_FACTOR),
            borrowerDebt - _debtToCover
        );
        if (initialHealthFactor >= finalHealthFactor)
            revert DSCEngine__HealthFactorNotImproved();

        address liquidator = msg.sender;
        s_userToDSCMinted[_borrower] -= _debtToCover;
        _burnDSCFromLiquidator(liquidator, _debtToCover);

        s_userToCollateralDeposits[_borrower][
            _collateralAddress
        ] -= collateralAmountToLiquidator;
        bool isSuccess = IERC20(_collateralAddress).transfer(
            liquidator,
            collateralAmountToLiquidator
        );
        if (!isSuccess) revert DSCEngine__TransferError();
    }

    function maximumAmountToMintByUser(
        address _user
    ) external view returns (uint) {
        uint totalCollateralDeposits = _getTotalCollateralDepositsInUSD(_user);
        return
            (totalCollateralDeposits * HF_SCALING_FACTOR) /
            MIN_COLLATERAL_RATIO;
    }

    function getCollateralByUser(
        address _user,
        address _collateralAddress
    ) external view returns (uint) {
        return s_userToCollateralDeposits[_user][_collateralAddress];
    }

    function getCollateralList() external view returns (address[] memory) {
        return s_collateralList;
    }

    function _burnDSCFromLiquidator(
        address _liquidator,
        uint _debtToCover
    ) private {
        bool isSuccess = i_stablecoin.transferFrom(
            _liquidator,
            address(this),
            _debtToCover
        );
        if (!isSuccess) revert DSCEngine__TransferError();
        i_stablecoin.burn(_debtToCover);
    }

    function _calculateHealthFactor(
        uint _totalCollateralDepositsInUSD,
        uint _totalDSCMinted
    ) private pure returns (uint) {
        return
            (_totalCollateralDepositsInUSD * HF_SCALING_FACTOR) /
            (_totalDSCMinted * MIN_COLLATERAL_RATIO);
    }

    function _getTotalCollateralDepositsInUSD(
        address _user
    ) private view returns (uint) {
        uint totalInUSD = 0;
        address[] memory collateralList = s_collateralList;
        for (uint i = 0; i < collateralList.length; i++) {
            uint collateralAmount = s_userToCollateralDeposits[_user][
                collateralList[i]
            ];
            uint collateralValueUSD = _getCollateralInUSD(
                collateralList[i],
                collateralAmount
            );
            totalInUSD += collateralValueUSD;
        }
        return totalInUSD;
    }

    // Valid collateral (target): 18 decimals
    // Chainlink price feed: 8 decimals
    function _getCollateralInUSD(
        address _address,
        uint _amount
    ) private view returns (uint) {
        uint feed = _getChainlinkDataFeedLatestAnswer(
            s_collateralToPriceFeed[_address]
        );
        return (feed * _amount) / FEED_PRECISION;
    }

    function _getChainlinkDataFeedLatestAnswer(
        address _feedAddress
    ) private view returns (uint) {
        AggregatorV3Interface dataFeed = AggregatorV3Interface(_feedAddress);
        (, int256 answer, , , ) = dataFeed.latestRoundData();
        return uint(answer);
    }
}
