// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "forge-std/Script.sol";
import "../src/BatchAirdrop.sol";

contract DeployBatchAirdrop is Script {
    function run() external returns (BatchAirdrop) {
        // Get deployment private key from environment
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        
        // Start broadcast
        vm.startBroadcast(deployerPrivateKey);
        
        // Deploy the contract
        BatchAirdrop batchAirdrop = new BatchAirdrop();
        
        console.log("BatchAirdrop deployed at:", address(batchAirdrop));
        console.log("Owner:", batchAirdrop.owner());
        
        vm.stopBroadcast();
        
        return batchAirdrop;
    }
}
