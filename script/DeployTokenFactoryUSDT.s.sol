// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {TokenFactoryUSDT} from "../src/factory/TokenFactoryUSDT.sol";

interface ISafeMultisigOwner {
    function getThreshold() external view returns (uint256);
    function getOwners() external view returns (address[] memory);
}

/// @notice Deploys the dual-payment Factory V2 to BNB Smart Chain mainnet only.
contract DeployTokenFactoryUSDT is Script {
    address internal constant BSC_USDT = 0x55d398326f99059fF775485246999027B3197955;

    function run() external returns (TokenFactoryUSDT factory) {
        require(block.chainid == 56, "BSC_MAINNET_ONLY");
        address owner = vm.envAddress("OWNER");
        address payable treasury = payable(vm.envAddress("TREASURY"));
        uint256 creationFee = vm.envOr("CREATION_FEE_WEI", uint256(2 ether));
        uint256 deployerKey = uint256(vm.envBytes32("DEPLOYER_PRIVATE_KEY"));

        require(owner != address(0), "OWNER_ZERO_ADDRESS");
        require(treasury != address(0), "TREASURY_ZERO_ADDRESS");
        require(owner != treasury, "OWNER_TREASURY_MUST_DIFFER");

        // Fee and treasury controls must be held by a Safe-style multisig.
        require(owner.code.length > 0, "OWNER_MUST_BE_MULTISIG_CONTRACT");
        uint256 threshold;
        address[] memory owners;
        try ISafeMultisigOwner(owner).getThreshold() returns (uint256 value) {
            threshold = value;
        } catch {
            revert("OWNER_NOT_SAFE_COMPATIBLE");
        }
        try ISafeMultisigOwner(owner).getOwners() returns (address[] memory values) {
            owners = values;
        } catch {
            revert("OWNER_NOT_SAFE_COMPATIBLE");
        }
        require(threshold >= 2 && threshold <= owners.length, "OWNER_MULTISIG_THRESHOLD_INVALID");

        require(IERC20Metadata(BSC_USDT).decimals() == 18, "UNEXPECTED_USDT_DECIMALS");
        require(
            keccak256(bytes(IERC20Metadata(BSC_USDT).symbol())) == keccak256(bytes("USDT")), "UNEXPECTED_USDT_SYMBOL"
        );

        vm.startBroadcast(deployerKey);
        factory = new TokenFactoryUSDT(owner, treasury, BSC_USDT, creationFee);
        vm.stopBroadcast();

        console2.log("TokenFactoryUSDT:", address(factory));
        console2.log("Payment token (BSC USDT):", BSC_USDT);
        console2.log("Owner:", owner);
        console2.log("Treasury:", treasury);
        console2.log("Creation fee (USDT base units):", creationFee);
        console2.log("Creation fee (fixed BNB wei):", factory.BNB_CREATION_FEE());
    }
}
