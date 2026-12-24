// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {TokenFactoryUSDT} from "../src/factory/TokenFactoryUSDT.sol";
import {LaunchToken} from "../src/token/LaunchToken.sol";

contract MockBscUSDT is ERC20 {
    constructor() ERC20("Tether USD", "USDT") {}

    function decimals() public pure override returns (uint8) {
        return 18;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function burn(address from, uint256 amount) external {
        _burn(from, amount);
    }
}

contract MockSixDecimalUSDT is ERC20 {
    constructor() ERC20("Tether USD", "USDT") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }
}

contract MockFeeOnTransferUSDT is ERC20 {
    constructor() ERC20("Taxed USD", "tUSDT") {}

    function decimals() public pure override returns (uint8) {
        return 18;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 tax = value / 100;
            super._update(from, to, value - tax);
            super._update(from, address(0), tax);
        } else {
            super._update(from, to, value);
        }
    }
}

contract RejectNativeFeeTreasury {
    receive() external payable {
        revert("REJECT_NATIVE_FEE");
    }
}

contract TokenFactorySelfOwnerDeploymentHelper {
    function deploy(address initialOwner, address payable treasury, address paymentToken, uint256 creationFee)
        external
        returns (address)
    {
        return address(new TokenFactoryUSDT(initialOwner, treasury, paymentToken, creationFee));
    }
}

contract TokenFactoryUSDTTest is Test {
    TokenFactoryUSDT internal factory;
    MockBscUSDT internal usdt;
    address internal treasury = address(0xBEEF);
    address internal creator = address(0xCAFE);
    uint256 internal fee = 2 ether;

    function setUp() public {
        usdt = new MockBscUSDT();
        factory = new TokenFactoryUSDT(address(this), payable(treasury), address(usdt), fee);
        usdt.mint(creator, 100 ether);
        vm.prank(creator);
        usdt.approve(address(factory), type(uint256).max);
    }

    function testRejectsFeeOnTransferPaymentTokenAndRollsBack() public {
        MockFeeOnTransferUSDT taxedUsdt = new MockFeeOnTransferUSDT();
        TokenFactoryUSDT taxedFactory = new TokenFactoryUSDT(address(this), payable(treasury), address(taxedUsdt), fee);
        taxedUsdt.mint(creator, 100 ether);
        vm.prank(creator);
        taxedUsdt.approve(address(taxedFactory), fee);

        vm.prank(creator);
        vm.expectRevert(
            abi.encodeWithSelector(TokenFactoryUSDT.IncorrectPaymentReceived.selector, fee, fee - fee / 100)
        );
        taxedFactory.createToken("Taxed Token", "TAX", 1_000, 18, fee, treasury);

        assertEq(taxedUsdt.balanceOf(creator), 100 ether);
        assertEq(taxedUsdt.balanceOf(treasury), 0);
        assertEq(taxedFactory.tokenCount(), 0);
    }

    function testFactoryUses18DecimalPaymentTokenAndTwoDollarFee() public view {
        assertEq(factory.FACTORY_VERSION(), 2);
        assertEq(factory.paymentTokenDecimals(), 18);
        assertEq(factory.creationFee(), 2 ether);
        assertEq(factory.MAX_CREATION_FEE(), 2 ether);
        assertEq(factory.BNB_CREATION_FEE(), 0.00431 ether);
        assertEq(address(factory.paymentToken()), address(usdt));
    }

    function testCreateTokenCollectsExactFeeAndMintsFixedSupply() public {
        vm.prank(creator);
        address tokenAddress = factory.createToken("Example Token", "EXT", 1_000_000, 18, fee, treasury);

        LaunchToken token = LaunchToken(tokenAddress);
        assertEq(token.name(), "Example Token");
        assertEq(token.symbol(), "EXT");
        assertEq(token.totalSupply(), 1_000_000 ether);
        assertEq(token.balanceOf(creator), 1_000_000 ether);
        assertEq(usdt.balanceOf(creator), 98 ether);
        assertEq(usdt.balanceOf(treasury), 2 ether);
        assertTrue(factory.isLaunchToken(tokenAddress));
        assertEq(factory.tokenCount(), 1);
        assertEq(factory.tokenAt(0), tokenAddress);
    }

    function testDeploymentFailureRollsBackUSDTTransferAndAllowance() public {
        vm.prank(creator);
        vm.expectRevert();
        factory.createToken("Overflow", "OVF", type(uint256).max, 1, fee, treasury);
        assertEq(usdt.balanceOf(creator), 100 ether);
        assertEq(usdt.balanceOf(treasury), 0);
        assertEq(usdt.allowance(creator, address(factory)), type(uint256).max);
        assertEq(factory.tokenCount(), 0);
    }

    function testRejectsInsufficientBalance() public {
        usdt.burn(creator, 100 ether);
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(TokenFactoryUSDT.InsufficientPaymentBalance.selector, fee, 0));
        factory.createToken("Example", "EXT", 100, 18, fee, treasury);
    }

    function testRejectsInsufficientAllowance() public {
        vm.prank(creator);
        usdt.approve(address(factory), 0);
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(TokenFactoryUSDT.InsufficientPaymentAllowance.selector, fee, 0));
        factory.createToken("Example", "EXT", 100, 18, fee, treasury);
    }

    function testRejectsTreasuryChangeAfterUserConfirmation() public {
        address confirmedTreasury = treasury;
        address changedTreasury = address(0xABCD);
        factory.setTreasury(payable(changedTreasury));

        vm.prank(creator);
        vm.expectRevert(
            abi.encodeWithSelector(TokenFactoryUSDT.TreasuryChanged.selector, changedTreasury, confirmedTreasury)
        );
        factory.createToken("Example", "EXT", 100, 18, fee, confirmedTreasury);

        assertEq(usdt.balanceOf(creator), 100 ether);
        assertEq(usdt.balanceOf(confirmedTreasury), 0);
        assertEq(usdt.balanceOf(changedTreasury), 0);
        assertEq(factory.tokenCount(), 0);
    }

    function testCreationFeeCannotExceedAdvertisedTwoUsdtCap() public {
        vm.expectRevert(TokenFactoryUSDT.InvalidFee.selector);
        factory.setCreationFee(3 ether);
        assertEq(factory.creationFee(), 2 ether);
    }

    function testRejectsFeeAboveUserConfirmedMaximum() public {
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(TokenFactoryUSDT.FeeExceedsMax.selector, fee, 1 ether));
        factory.createToken("Example", "EXT", 100, 18, 1 ether, treasury);
        assertEq(usdt.balanceOf(creator), 100 ether);
    }

    function testRejectsSixDecimalPaymentToken() public {
        MockSixDecimalUSDT sixDecimal = new MockSixDecimalUSDT();
        vm.expectRevert(TokenFactoryUSDT.InvalidFee.selector);
        new TokenFactoryUSDT(address(this), payable(treasury), address(sixDecimal), 1_000_000);
    }

    function testOwnerAndTreasuryMustDiffer() public {
        vm.expectRevert(TokenFactoryUSDT.OwnerTreasuryMustDiffer.selector);
        new TokenFactoryUSDT(address(this), payable(address(this)), address(usdt), fee);
    }

    function testRejectsInitialFeeAboveTwoUsdtCap() public {
        vm.expectRevert(TokenFactoryUSDT.InvalidFee.selector);
        new TokenFactoryUSDT(address(this), payable(treasury), address(usdt), 3 ether);
    }

    function testRejectsZeroCreationFeeAtDeployment() public {
        vm.expectRevert(TokenFactoryUSDT.InvalidFee.selector);
        new TokenFactoryUSDT(address(this), payable(treasury), address(usdt), 0);
    }

    function testRejectsZeroCreationFeeUpdate() public {
        vm.expectRevert(TokenFactoryUSDT.InvalidFee.selector);
        factory.setCreationFee(0);
        assertEq(factory.creationFee(), fee);
    }

    function testOnlyOwnerCanChangeFee() public {
        vm.prank(creator);
        vm.expectRevert();
        factory.setCreationFee(3 ether);
    }

    function testOwnerCanChangeTreasury() public {
        address nextTreasury = address(0x123456);
        factory.setTreasury(payable(nextTreasury));
        assertEq(factory.treasury(), nextTreasury);
    }

    function testRejectsFactoryAsTreasury() public {
        vm.expectRevert(TokenFactoryUSDT.TreasuryCannotBeFactory.selector);
        factory.setTreasury(payable(address(factory)));
        assertEq(factory.treasury(), treasury);
    }

    function testRejectsSelfAsInitialOwner() public {
        TokenFactorySelfOwnerDeploymentHelper deployer = new TokenFactorySelfOwnerDeploymentHelper();
        address predictedFactory = vm.computeCreateAddress(address(deployer), 1);
        vm.expectRevert(TokenFactoryUSDT.OwnerCannotBeFactory.selector);
        deployer.deploy(predictedFactory, payable(treasury), address(usdt), fee);
    }

    function testRejectsOwnershipRenunciation() public {
        vm.expectRevert(TokenFactoryUSDT.InvalidAddress.selector);
        factory.renounceOwnership();
        assertEq(factory.owner(), address(this));
    }

    function testRejectsFactoryAsOwner() public {
        factory.transferOwnership(address(factory));
        vm.prank(address(factory));
        vm.expectRevert(TokenFactoryUSDT.OwnerCannotBeFactory.selector);
        factory.acceptOwnership();
        assertEq(factory.owner(), address(this));
    }

    function testCreateTokenWithExactBnbFee() public {
        uint256 bnbFee = factory.BNB_CREATION_FEE();
        vm.deal(creator, 1 ether);
        uint256 treasuryBefore = treasury.balance;
        vm.prank(creator);
        address tokenAddress = factory.createTokenWithBNB{value: bnbFee}("BNB Token", "BNBT", 1_000, 18, treasury);

        LaunchToken token = LaunchToken(tokenAddress);
        assertEq(token.totalSupply(), 1_000 ether);
        assertEq(token.balanceOf(creator), 1_000 ether);
        assertEq(treasury.balance - treasuryBefore, bnbFee);
        assertEq(usdt.balanceOf(creator), 100 ether);
        assertEq(factory.tokenCount(), 1);
        assertTrue(factory.isLaunchToken(tokenAddress));
    }

    function testRejectsIncorrectBnbFee() public {
        uint256 bnbFee = factory.BNB_CREATION_FEE();
        vm.deal(creator, 1 ether);
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(TokenFactoryUSDT.IncorrectNativeFee.selector, bnbFee, bnbFee - 1));
        factory.createTokenWithBNB{value: bnbFee - 1}("BNB Token", "BNBT", 1_000, 18, treasury);
        assertEq(treasury.balance, 0);
        assertEq(factory.tokenCount(), 0);
    }

    function testRejectsBnbPaymentAfterTreasuryChanges() public {
        address confirmedTreasury = treasury;
        address changedTreasury = address(0xABCD);
        factory.setTreasury(payable(changedTreasury));
        uint256 bnbFee = factory.BNB_CREATION_FEE();
        vm.deal(creator, 1 ether);
        uint256 creatorBefore = creator.balance;

        vm.prank(creator);
        vm.expectRevert(
            abi.encodeWithSelector(TokenFactoryUSDT.TreasuryChanged.selector, changedTreasury, confirmedTreasury)
        );
        factory.createTokenWithBNB{value: bnbFee}("BNB Token", "BNBT", 1_000, 18, confirmedTreasury);

        assertEq(creator.balance, creatorBefore);
        assertEq(confirmedTreasury.balance, 0);
        assertEq(changedTreasury.balance, 0);
        assertEq(factory.tokenCount(), 0);
    }

    function testBnbPaymentRollsBackWhenTreasuryRejectsNativeTransfer() public {
        RejectNativeFeeTreasury rejectingTreasury = new RejectNativeFeeTreasury();
        factory.setTreasury(payable(address(rejectingTreasury)));
        uint256 bnbFee = factory.BNB_CREATION_FEE();
        vm.deal(creator, 1 ether);
        uint256 creatorBefore = creator.balance;

        vm.prank(creator);
        vm.expectRevert(TokenFactoryUSDT.NativeFeeTransferFailed.selector);
        factory.createTokenWithBNB{value: bnbFee}(
            "BNB Token", "BNBT", 1_000, 18, address(rejectingTreasury)
        );

        assertEq(creator.balance, creatorBefore);
        assertEq(address(rejectingTreasury).balance, 0);
        assertEq(factory.tokenCount(), 0);
    }

    function testBnbPaymentRollsBackWhenTokenDeploymentFails() public {
        uint256 bnbFee = factory.BNB_CREATION_FEE();
        vm.deal(creator, 1 ether);
        uint256 creatorBefore = creator.balance;
        vm.prank(creator);
        vm.expectRevert();
        factory.createTokenWithBNB{value: bnbFee}("Overflow", "OVF", type(uint256).max, 1, treasury);
        assertEq(creator.balance, creatorBefore);
        assertEq(treasury.balance, 0);
        assertEq(factory.tokenCount(), 0);
    }

    function testFuzzCreateTokenSupply(uint96 amount) public {
        vm.assume(amount > 0);
        vm.prank(creator);
        address tokenAddress = factory.createToken("Fuzz", "FUZ", amount, 0, fee, treasury);
        assertEq(LaunchToken(tokenAddress).totalSupply(), amount);
        assertEq(usdt.balanceOf(treasury), fee);
    }
}
