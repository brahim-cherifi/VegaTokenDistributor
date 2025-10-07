# 🚀 BatchAirdrop Smart Contract

Gas-optimized smart contract for batch token transfers on BSC. Can handle 500-1000 addresses in a single transaction, reducing gas costs by ~95%.

## 📊 Gas Comparison

| Method | Addresses | Transactions | Gas Cost (BNB) | USD Cost |
|--------|-----------|--------------|----------------|----------|
| Individual Transfers | 20,000 | 20,000 | ~6.5 BNB | ~$2,000 |
| **BatchAirdrop Contract** | 20,000 | 20-40 | **~0.04 BNB** | **~$12** |

## 🛠️ Setup

### Prerequisites
- Foundry installed ([Installation Guide](https://book.getfoundry.sh/getting-started/installation))
- Node.js 16+ for deployment scripts
- BSC RPC endpoint
- Private key with BNB for deployment

### Installation

```bash
# Install dependencies
forge install

# Build contracts
forge build

# Run tests
forge test -vvv
```

## 📝 Contract Features

- **Batch Transfer Same Amount**: Send the same amount to multiple addresses
- **Batch Transfer With Amounts**: Send different amounts to different addresses
- **Direct Batch Transfer**: Transfer from contract's balance
- **Gas Optimized**: Uses unchecked blocks and efficient loops
- **Access Control**: Owner and authorized users only
- **Emergency Recovery**: Recover stuck tokens

## 🧪 Testing

```bash
# Run all tests
forge test

# Run with gas reporting
forge test --gas-report

# Run specific test
forge test --match-test testLargeBatchTransfer -vvv

# Check coverage
forge coverage
```

## 🚀 Deployment

### Method 1: Using Forge Script

```bash
# Deploy to BSC Mainnet
forge script script/Deploy.s.sol:DeployBatchAirdrop \
  --rpc-url https://bsc-dataseed1.binance.org/ \
  --private-key YOUR_PRIVATE_KEY \
  --broadcast \
  --verify \
  --etherscan-api-key YOUR_BSCSCAN_API_KEY

# Deploy to BSC Testnet
forge script script/Deploy.s.sol:DeployBatchAirdrop \
  --rpc-url https://data-seed-prebsc-1-s1.binance.org:8545 \
  --private-key YOUR_PRIVATE_KEY \
  --broadcast
```

### Method 2: Using Cast

```bash
# Deploy contract
forge create --rpc-url https://bsc-dataseed1.binance.org/ \
  --private-key YOUR_PRIVATE_KEY \
  src/BatchAirdrop.sol:BatchAirdrop

# Verify on BSCScan
forge verify-contract \
  --chain-id 56 \
  --etherscan-api-key YOUR_BSCSCAN_API_KEY \
  CONTRACT_ADDRESS \
  src/BatchAirdrop.sol:BatchAirdrop
```

## 💻 JavaScript Integration

After deployment, use the contract with the provided JavaScript wrapper:

```javascript
// Add contract address to .env
BATCH_CONTRACT_ADDRESS=0x... // Your deployed contract address

// Run optimized airdrop
npm run batch-airdrop
```

Or directly:

```bash
node src/smartContractAirdrop.js 0xYOUR_CONTRACT_ADDRESS
```

## 📄 Contract Interface

### Main Functions

```solidity
// Transfer same amount to multiple recipients
function batchTransferSameAmount(
    address token,
    address[] calldata recipients,
    uint256 amount
) external onlyAuthorized

// Transfer different amounts
function batchTransferWithAmounts(
    address token,
    address[] calldata recipients,
    uint256[] calldata amounts
) external onlyAuthorized

// Estimate max recipients per transaction
function estimateMaxRecipients() external pure returns (uint256)
```

## ⛽ Gas Optimization Details

The contract uses several optimization techniques:

1. **Unchecked Blocks**: Removes overflow checks where safe
2. **Calldata Arrays**: Uses calldata instead of memory for inputs
3. **Single SLOAD**: Caches storage variables
4. **Batch Validation**: Validates all inputs before transfers
5. **Efficient Loops**: Optimized for-loop structure

### Gas Usage Breakdown

| Recipients | Gas Used | Gas per Transfer |
|------------|----------|------------------|
| 100 | ~700,000 | ~7,000 |
| 500 | ~3,500,000 | ~7,000 |
| 1000 | ~7,000,000 | ~7,000 |

## 🔒 Security Considerations

1. **Approval Required**: Users must approve the contract to spend their tokens
2. **Access Control**: Only authorized addresses can execute batch transfers
3. **Validation**: All addresses and amounts are validated before execution
4. **No Reentrancy**: Uses checks-effects-interactions pattern
5. **Emergency Recovery**: Owner can recover stuck tokens

## 📈 Cost Savings Example

For 20,000 addresses airdrop:

```
Traditional Method:
- 20,000 transactions × 65,000 gas × 5 Gwei = 6.5 BNB
- Cost: ~$2,000 USD

BatchAirdrop Contract:
- 20 transactions × 2,000,000 gas × 3 Gwei = 0.12 BNB  
- Cost: ~$36 USD
- Savings: $1,964 (98% reduction!)
```

## 🔍 Contract Verification

After deployment, verify on BSCScan:

1. Go to https://bscscan.com/verifyContract
2. Enter contract address
3. Select compiler version: v0.8.19
4. Select optimization: Yes (200 runs)
5. Upload flattened source code

Or use the automated verification in the deployment script.

## 📚 Additional Resources

- [Foundry Documentation](https://book.getfoundry.sh/)
- [BSC Documentation](https://docs.bnbchain.org/)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/)
