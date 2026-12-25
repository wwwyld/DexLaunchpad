// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {LaunchToken} from "../token/LaunchToken.sol";

/// @title TokenFactoryUSDT
/// @notice Creates fixed-supply tokens and charges either exact BSC USDT or fixed native BNB.
/// @dev The BSC payment token is immutable. Fee collection and token deployment are atomic:
///      if token deployment fails, the selected fee transfer is reverted with the whole transaction.
contract TokenFactoryUSDT is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant FACTORY_VERSION = 2;
    uint256 public constant MAX_CREATION_FEE = 2 ether;
    /// @notice Fixed native BNB fee, priced once at approximately 2 USDT.
    /// @dev 0.00431 BNB; this value does not auto-adjust with the market price.
    uint256 public constant BNB_CREATION_FEE = 0.00431 ether;

    IERC20 public immutable paymentToken;
    uint8 public immutable paymentTokenDecimals;
    address payable public treasury;
    uint256 public creationFee;

    mapping(address => bool) public isLaunchToken;
    address[] private _tokens;

    error InvalidAddress();
    error OwnerTreasuryMustDiffer();
    error TreasuryCannotBeFactory();
    error OwnerCannotBeFactory();
    error InvalidPaymentToken();
    error InvalidFee();
    error FeeExceedsMax(uint256 currentFee, uint256 maxFee);
    error InsufficientPaymentBalance(uint256 required, uint256 available);
    error InsufficientPaymentAllowance(uint256 required, uint256 available);
    error IncorrectPaymentReceived(uint256 expected, uint256 received);
    error TreasuryCannotCreate();
    error TreasuryChanged(address currentTreasury, address expectedTreasury);
    error InvalidTokenParameters();
    error IncorrectNativeFee(uint256 expected, uint256 received);
    error NativeFeeTransferFailed();

    /// @dev paymentToken is address(0) when the service fee was paid in native BNB.
    event TokenCreated(
        address indexed token, address indexed creator, address indexed paymentToken, uint256 creationFee
    );
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);
    event CreationFeeUpdated(uint256 oldFee, uint256 newFee);

    constructor(address initialOwner_, address payable treasury_, address paymentToken_, uint256 creationFee_)
        Ownable(initialOwner_)
    {
        if (initialOwner_ == address(0) || treasury_ == address(0) || paymentToken_ == address(0)) {
            revert InvalidAddress();
        }
        if (initialOwner_ == address(this)) revert OwnerCannotBeFactory();
        if (treasury_ == initialOwner_) revert OwnerTreasuryMustDiffer();
        if (treasury_ == address(this)) revert TreasuryCannotBeFactory();
        if (paymentToken_.code.length == 0) revert InvalidPaymentToken();

        uint8 decimals_;
        try IERC20Metadata(paymentToken_).decimals() returns (uint8 value) {
            decimals_ = value;
        } catch {
            revert InvalidPaymentToken();
        }
        if (decimals_ != 18 || creationFee_ != MAX_CREATION_FEE) revert InvalidFee();

        paymentToken = IERC20(paymentToken_);
        paymentTokenDecimals = decimals_;
        treasury = treasury_;
        creationFee = creationFee_;
    }

    /// @param maxFee Maximum USDT amount (smallest token units) accepted by the caller.
    /// The UI should read creationFee immediately before asking the user to submit.
    function createToken(
        string calldata name_,
        string calldata symbol_,
        uint256 wholeTokenSupply_,
        uint8 decimals_,
        uint256 maxFee,
        address expectedTreasury
    ) external nonReentrant returns (address token) {
        if (
            bytes(name_).length == 0 || bytes(name_).length > 64 || bytes(symbol_).length == 0
                || bytes(symbol_).length > 16 || wholeTokenSupply_ == 0 || decimals_ > 18
        ) {
            revert InvalidTokenParameters();
        }
        if (msg.sender == treasury) revert TreasuryCannotCreate();
        if (treasury != expectedTreasury) revert TreasuryChanged(treasury, expectedTreasury);
        if (creationFee > maxFee) revert FeeExceedsMax(creationFee, maxFee);

        uint256 balance = paymentToken.balanceOf(msg.sender);
        if (balance < creationFee) revert InsufficientPaymentBalance(creationFee, balance);
        uint256 allowed = paymentToken.allowance(msg.sender, address(this));
        if (allowed < creationFee) revert InsufficientPaymentAllowance(creationFee, allowed);

        uint256 treasuryBefore = paymentToken.balanceOf(treasury);
        paymentToken.safeTransferFrom(msg.sender, treasury, creationFee);
        uint256 treasuryAfter = paymentToken.balanceOf(treasury);
        uint256 received = treasuryAfter >= treasuryBefore ? treasuryAfter - treasuryBefore : 0;
        if (received != creationFee) revert IncorrectPaymentReceived(creationFee, received);

        LaunchToken created = new LaunchToken(name_, symbol_, wholeTokenSupply_, decimals_, msg.sender);
        token = address(created);
        isLaunchToken[token] = true;
        _tokens.push(token);

        emit TokenCreated(token, msg.sender, address(paymentToken), creationFee);
    }

    /// @notice Creates a token and charges the fixed native BNB fee.
    /// @dev BNB fee collection and token deployment are atomic. The exact fee is forwarded to Treasury.
    function createTokenWithBNB(
        string calldata name_,
        string calldata symbol_,
        uint256 wholeTokenSupply_,
        uint8 decimals_,
        address expectedTreasury
    ) external payable nonReentrant returns (address token) {
        if (msg.value != BNB_CREATION_FEE) {
            revert IncorrectNativeFee(BNB_CREATION_FEE, msg.value);
        }
        if (
            bytes(name_).length == 0 || bytes(name_).length > 64 || bytes(symbol_).length == 0
                || bytes(symbol_).length > 16 || wholeTokenSupply_ == 0 || decimals_ > 18
        ) {
            revert InvalidTokenParameters();
        }
        if (msg.sender == treasury) revert TreasuryCannotCreate();
        if (treasury != expectedTreasury) revert TreasuryChanged(treasury, expectedTreasury);

        (bool sent,) = treasury.call{value: msg.value}("");
        if (!sent) revert NativeFeeTransferFailed();

        LaunchToken created = new LaunchToken(name_, symbol_, wholeTokenSupply_, decimals_, msg.sender);
        token = address(created);
        isLaunchToken[token] = true;
        _tokens.push(token);

        emit TokenCreated(token, msg.sender, address(0), BNB_CREATION_FEE);
    }

    function setTreasury(address payable newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert InvalidAddress();
        if (newTreasury == address(this)) revert TreasuryCannotBeFactory();
        if (newTreasury == owner()) revert OwnerTreasuryMustDiffer();
        emit TreasuryUpdated(treasury, newTreasury);
        treasury = newTreasury;
    }

    function _transferOwnership(address newOwner) internal override {
        if (newOwner == address(0)) revert InvalidAddress();
        if (newOwner == address(this)) revert OwnerCannotBeFactory();
        if (newOwner == treasury) revert OwnerTreasuryMustDiffer();
        super._transferOwnership(newOwner);
    }

    function setCreationFee(uint256 newFee) external onlyOwner {
        if (newFee != MAX_CREATION_FEE) revert InvalidFee();
        emit CreationFeeUpdated(creationFee, newFee);
        creationFee = newFee;
    }

    function tokenCount() external view returns (uint256) {
        return _tokens.length;
    }

    function tokenAt(uint256 index) external view returns (address) {
        return _tokens[index];
    }
}
