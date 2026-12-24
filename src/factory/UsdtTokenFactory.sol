// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {LaunchToken} from "../token/LaunchToken.sol";

/// @title UsdtTokenFactory
/// @notice Creates fixed-supply launch tokens and collects an exact 2 USDT fee atomically.
contract UsdtTokenFactory is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant FACTORY_VERSION = 3;
    uint256 public constant CREATION_FEE = 2 ether;

    IERC20 public immutable feeToken;
    address public treasury;
    mapping(address => bool) public isLaunchToken;
    address[] private _tokens;

    error InvalidAddress();
    error OwnerTreasuryMustDiffer();
    error InvalidTokenParameters();
    error IncorrectFeeTokenAmount(uint256 expected, uint256 received);

    event TokenCreated(
        address indexed token,
        address indexed creator,
        string name,
        string symbol,
        uint256 wholeTokenSupply,
        uint8 decimals
    );
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);

    constructor(address initialOwner_, address treasury_, IERC20 feeToken_)
        Ownable(initialOwner_)
    {
        if (treasury_ == address(0) || address(feeToken_) == address(0)) revert InvalidAddress();
        if (treasury_ == initialOwner_) revert OwnerTreasuryMustDiffer();
        treasury = treasury_;
        feeToken = feeToken_;
    }

    /// @dev Caller must approve exactly CREATION_FEE (or a larger allowance) before calling.
    /// USDT transfer and token creation share one transaction: any failure reverts both.
    function createToken(
        string calldata name_,
        string calldata symbol_,
        uint256 wholeTokenSupply_,
        uint8 decimals_
    ) external nonReentrant returns (address token) {
        if (
            bytes(name_).length == 0 || bytes(name_).length > 64 ||
            bytes(symbol_).length == 0 || bytes(symbol_).length > 16 ||
            wholeTokenSupply_ == 0 || decimals_ > 18
        ) revert InvalidTokenParameters();

        uint256 beforeBalance = feeToken.balanceOf(treasury);
        feeToken.safeTransferFrom(msg.sender, treasury, CREATION_FEE);
        uint256 received = feeToken.balanceOf(treasury) - beforeBalance;
        if (received != CREATION_FEE) revert IncorrectFeeTokenAmount(CREATION_FEE, received);

        LaunchToken created = new LaunchToken(name_, symbol_, wholeTokenSupply_, decimals_, msg.sender);
        token = address(created);
        isLaunchToken[token] = true;
        _tokens.push(token);

        emit TokenCreated(token, msg.sender, name_, symbol_, wholeTokenSupply_, decimals_);
    }

    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert InvalidAddress();
        if (newTreasury == owner()) revert OwnerTreasuryMustDiffer();
        emit TreasuryUpdated(treasury, newTreasury);
        treasury = newTreasury;
    }

    function _transferOwnership(address newOwner) internal override {
        if (newOwner != address(0) && newOwner == treasury) revert OwnerTreasuryMustDiffer();
        super._transferOwnership(newOwner);
    }

    function tokenCount() external view returns (uint256) {
        return _tokens.length;
    }

    function tokenAt(uint256 index) external view returns (address) {
        return _tokens[index];
    }
}
