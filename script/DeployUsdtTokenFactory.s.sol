// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {UsdtTokenFactory} from "../src/factory/UsdtTokenFactory.sol";

/// @notice Deploys the USDT-fee factory. Run only after checking OWNER, TREASURY and USDT_TOKEN.
contract DeployUsdtTokenFactory is Script {
    function run() external returns (UsdtTokenFactory factory) {
        address owner = vm.envAddress("OWNER");
        address treasury = vm.envAddress("TREASURY");
        IERC20 usdt = IERC20(vm.envAddress("USDT_TOKEN"));
        uint256 deployerKey = uint256(vm.envBytes32("DEPLOYER_PRIVATE_KEY"));

        require(owner != address(0), "OWNER_ZERO_ADDRESS");
        require(treasury != address(0), "TREASURY_ZERO_ADDRESS");
        require(owner != treasury, "OWNER_TREASURY_MUST_DIFFER");
        require(address(usdt) != address(0), "USDT_ZERO_ADDRESS");

        vm.startBroadcast(deployerKey);
        factory = new UsdtTokenFactory(owner, treasury, usdt);
        vm.stopBroadcast();

        console2.log("UsdtTokenFactory:", address(factory));
        console2.log("Owner:", owner);
        console2.log("Treasury:", treasury);
        console2.log("USDT token:", address(usdt));
        console2.log("Creation fee (USDT base units):", factory.CREATION_FEE());
    }
}
