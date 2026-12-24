// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {UsdtTokenFactory} from "../src/factory/UsdtTokenFactory.sol";
import {LaunchToken} from "../src/token/LaunchToken.sol";

contract MockUSDT is ERC20 {
    constructor() ERC20("Mock USDT", "USDT") {}
    function mint(address to, uint256 amount) external { _mint(to, amount); }
}

contract UsdtTokenFactoryTest is Test {
    MockUSDT internal usdt;
    UsdtTokenFactory internal factory;
    address internal treasury = address(0xBEEF);
    address internal creator = address(0xCAFE);

    function setUp() public {
        usdt = new MockUSDT();
        factory = new UsdtTokenFactory(address(this), treasury, usdt);
        usdt.mint(creator, 10 ether);
    }

    function testFeeIsExactlyTwoTokensWithEighteenDecimals() public view {
        assertEq(factory.CREATION_FEE(), 2 ether);
        assertEq(address(factory.feeToken()), address(usdt));
        assertEq(factory.FACTORY_VERSION(), 3);
    }

    function testCreateTokenCollectsFeeAndMintsSupplyToCreator() public {
        vm.startPrank(creator);
        usdt.approve(address(factory), 2 ether);
        address tokenAddress = factory.createToken("Example", "EXT", 1_000_000, 18);
        vm.stopPrank();

        LaunchToken token = LaunchToken(tokenAddress);
        assertEq(token.balanceOf(creator), 1_000_000 ether);
        assertEq(token.totalSupply(), 1_000_000 ether);
        assertEq(usdt.balanceOf(treasury), 2 ether);
        assertEq(usdt.balanceOf(creator), 8 ether);
        assertTrue(factory.isLaunchToken(tokenAddress));
        assertEq(factory.tokenCount(), 1);
        assertEq(factory.tokenAt(0), tokenAddress);
    }

    function testInsufficientAllowanceRevertsWithoutCreatingToken() public {
        vm.prank(creator);
        vm.expectRevert();
        factory.createToken("Example", "EXT", 1000, 18);
        assertEq(factory.tokenCount(), 0);
        assertEq(usdt.balanceOf(treasury), 0);
    }

    function testInsufficientBalanceRevertsWithoutCreatingToken() public {
        usdt.mint(creator, 1 ether);
        vm.startPrank(creator);
        usdt.approve(address(factory), type(uint256).max);
        vm.expectRevert();
        factory.createToken("Example", "EXT", 1000, 18);
        vm.stopPrank();
        assertEq(factory.tokenCount(), 0);
    }

    function testInvalidParametersDoNotChargeFee() public {
        vm.startPrank(creator);
        usdt.approve(address(factory), 2 ether);
        vm.expectRevert(UsdtTokenFactory.InvalidTokenParameters.selector);
        factory.createToken("", "EXT", 1000, 18);
        vm.stopPrank();
        assertEq(usdt.balanceOf(treasury), 0);
        assertEq(factory.tokenCount(), 0);
    }

    function testTreasuryCanBeUpdatedByOwnerOnly() public {
        address nextTreasury = address(0x1234);
        factory.setTreasury(nextTreasury);
        assertEq(factory.treasury(), nextTreasury);
        vm.prank(creator);
        vm.expectRevert();
        factory.setTreasury(address(0x5678));
    }

    function testCannotSetTreasuryToOwner() public {
        vm.expectRevert(UsdtTokenFactory.OwnerTreasuryMustDiffer.selector);
        factory.setTreasury(address(this));
    }

    function testCannotConstructWithZeroFeeToken() public {
        vm.expectRevert(UsdtTokenFactory.InvalidAddress.selector);
        new UsdtTokenFactory(address(this), treasury, MockUSDT(address(0)));
    }

    function testOwnershipTransferCannotCollapseTreasuryControl() public {
        factory.transferOwnership(treasury);
        vm.prank(treasury);
        vm.expectRevert(UsdtTokenFactory.OwnerTreasuryMustDiffer.selector);
        factory.acceptOwnership();
        assertEq(factory.owner(), address(this));
    }
}
