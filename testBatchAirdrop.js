const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const chalk = require('chalk');
const ora = require('ora');
const { config, tokenABI } = require('./src/config');
require('dotenv').config();

// BatchAirdrop contract ABI (minimal)
const BATCH_AIRDROP_ABI = [
  {
    "inputs": [
      { "name": "token", "type": "address" },
      { "name": "recipients", "type": "address[]" },
      { "name": "amount", "type": "uint256" }
    ],
    "name": "batchTransferSameAmount",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

async function testBatchAirdrop() {
  console.log(chalk.cyan.bold('\n🧪 Testing BatchAirdrop with 1,000 Wallets\n'));
  
  try {
    // Connect to BSC
    const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org/');
    
    if (!process.env.PRIVATE_KEY || process.env.PRIVATE_KEY === 'YOUR_PRIVATE_KEY_HERE') {
      throw new Error('Please set your private key in the .env file');
    }
    
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    
    // Get contract address
    const contractAddress = process.env.BATCH_CONTRACT_ADDRESS;
    if (!contractAddress) {
      throw new Error('Please deploy the contract first and set BATCH_CONTRACT_ADDRESS in .env');
    }
    
    console.log(chalk.white('📄 Batch Contract:', chalk.yellow(contractAddress)));
    console.log(chalk.white('💰 Token Contract:', chalk.yellow(config.token.address)));
    console.log(chalk.white('👤 Your Address:', chalk.yellow(wallet.address)));
    
    // Initialize contracts
    const tokenContract = new ethers.Contract(config.token.address, tokenABI, wallet);
    const batchContract = new ethers.Contract(contractAddress, BATCH_AIRDROP_ABI, wallet);
    
    // Check token balance
    const tokenDecimals = await tokenContract.decimals();
    const tokenSymbol = await tokenContract.symbol();
    const tokenBalance = await tokenContract.balanceOf(wallet.address);
    console.log(chalk.white('🪙 Token Balance:', chalk.yellow(
      ethers.formatUnits(tokenBalance, tokenDecimals),
      tokenSymbol
    )));
    
    // Check BNB balance
    const bnbBalance = await provider.getBalance(wallet.address);
    console.log(chalk.white('⛽ BNB Balance:', chalk.yellow(ethers.formatEther(bnbBalance), 'BNB')));
    
    // Load test wallets
    console.log(chalk.cyan('\n📂 Loading 1,000 test wallets...'));
    const wallets = [];
    
    await new Promise((resolve, reject) => {
      fs.createReadStream('./data/test_wallets_1000.csv')
        .pipe(csv())
        .on('data', (row) => {
          if (row.Address || row.address) {
            wallets.push(row.Address || row.address);
          }
        })
        .on('end', () => {
          console.log(chalk.green(`✅ Loaded ${wallets.length} addresses`));
          resolve();
        })
        .on('error', reject);
    });
    
    // Set amount per wallet (small amount for testing)
    const amountPerWallet = '10'; // 10 tokens per wallet
    const totalAmount = parseFloat(amountPerWallet) * wallets.length;
    const amountWei = ethers.parseUnits(amountPerWallet, tokenDecimals);
    const totalAmountWei = amountWei * BigInt(wallets.length);
    
    console.log(chalk.cyan('\n📊 Test Airdrop Summary:'));
    console.log(chalk.white(`• Recipients: ${chalk.bold(wallets.length)} addresses`));
    console.log(chalk.white(`• Amount per wallet: ${chalk.bold(amountPerWallet)} ${tokenSymbol}`));
    console.log(chalk.white(`• Total tokens needed: ${chalk.bold(totalAmount.toLocaleString())} ${tokenSymbol}`));
    
    // Check if enough tokens
    if (tokenBalance < totalAmountWei) {
      throw new Error(`Insufficient tokens. Need ${totalAmount}, have ${ethers.formatUnits(tokenBalance, tokenDecimals)}`);
    }
    
    // Check token approval
    console.log(chalk.cyan('\n🔐 Checking token approval...'));
    const currentAllowance = await tokenContract.allowance(wallet.address, contractAddress);
    
    if (currentAllowance < totalAmountWei) {
      const spinner = ora('Approving tokens for batch contract...').start();
      
      const approveTx = await tokenContract.approve(
        contractAddress,
        ethers.MaxUint256,
        { gasPrice: ethers.parseUnits('0.1', 'gwei') }
      );
      
      spinner.text = 'Waiting for approval confirmation...';
      await approveTx.wait();
      spinner.succeed(chalk.green('✅ Token approval confirmed'));
    } else {
      console.log(chalk.green('✅ Tokens already approved'));
    }
    
    // Estimate gas
    console.log(chalk.cyan('\n⛽ Estimating gas for batch transfer...'));
    
    try {
      const estimatedGas = await batchContract.batchTransferSameAmount.estimateGas(
        config.token.address,
        wallets,
        amountWei
      );
      
      const gasLimit = estimatedGas * 120n / 100n; // Add 20% buffer
      const gasPrice = ethers.parseUnits('0.1', 'gwei');
      const estimatedCost = gasLimit * gasPrice;
      
      console.log(chalk.white('• Estimated gas:', chalk.yellow(estimatedGas.toString(), 'units')));
      console.log(chalk.white('• Gas limit (with buffer):', chalk.yellow(gasLimit.toString(), 'units')));
      console.log(chalk.white('• Gas price:', chalk.yellow('0.1 Gwei')));
      console.log(chalk.white('• Estimated cost:', chalk.green.bold(ethers.formatEther(estimatedCost), 'BNB')));
      console.log(chalk.white('• Cost per wallet:', chalk.green.bold(ethers.formatEther(estimatedCost / BigInt(wallets.length)), 'BNB')));
      
      // Confirmation
      console.log(chalk.yellow('\n⚠️  Ready to send batch airdrop to 1,000 addresses'));
      console.log(chalk.yellow('This will execute in 10 seconds. Press Ctrl+C to cancel.\n'));
      
      for (let i = 10; i > 0; i--) {
        process.stdout.write(chalk.yellow(`Starting in ${i} seconds...\r`));
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
      console.log('');
      
      // Execute batch transfer
      const spinner = ora('Sending batch transfer to 1,000 addresses...').start();
      
      const tx = await batchContract.batchTransferSameAmount(
        config.token.address,
        wallets,
        amountWei,
        {
          gasLimit: gasLimit,
          gasPrice: gasPrice
        }
      );
      
      spinner.text = `Transaction sent! Hash: ${tx.hash}\nWaiting for confirmation...`;
      
      const receipt = await tx.wait();
      
      spinner.succeed(chalk.green.bold('✅ Batch transfer completed successfully!'));
      
      // Display results
      const actualGasCost = receipt.gasUsed * receipt.gasPrice;
      
      console.log(chalk.green.bold('\n🎉 Test Batch Airdrop Successful!\n'));
      console.log(chalk.white('📊 Transaction Details:'));
      console.log(chalk.white(`• Transaction Hash: ${chalk.cyan(receipt.hash)}`));
      console.log(chalk.white(`• Block Number: ${chalk.yellow(receipt.blockNumber)}`));
      console.log(chalk.white(`• Gas Used: ${chalk.yellow(receipt.gasUsed.toString())} units`));
      console.log(chalk.white(`• Actual Cost: ${chalk.green.bold(ethers.formatEther(actualGasCost))} BNB`));
      console.log(chalk.white(`• Cost per wallet: ${chalk.green.bold(ethers.formatEther(actualGasCost / BigInt(wallets.length)))} BNB`));
      
      console.log(chalk.white('\n🔗 View on BSCScan:'));
      console.log(chalk.blue(`https://bscscan.com/tx/${receipt.hash}`));
      
      // Save results
      const results = {
        success: true,
        transactionHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        recipients: wallets.length,
        amountPerWallet: amountPerWallet,
        totalAmount: totalAmount,
        gasUsed: receipt.gasUsed.toString(),
        gasCost: ethers.formatEther(actualGasCost) + ' BNB',
        costPerWallet: ethers.formatEther(actualGasCost / BigInt(wallets.length)) + ' BNB',
        timestamp: new Date().toISOString()
      };
      
      fs.writeFileSync('./logs/test_batch_1000.json', JSON.stringify(results, null, 2));
      console.log(chalk.white('\n📝 Results saved to:', chalk.gray('./logs/test_batch_1000.json')));
      
      // Check a few random wallets to verify
      console.log(chalk.cyan('\n🔍 Verifying random recipients...'));
      for (let i = 0; i < 3; i++) {
        const randomIndex = Math.floor(Math.random() * wallets.length);
        const randomWallet = wallets[randomIndex];
        const balance = await tokenContract.balanceOf(randomWallet);
        console.log(chalk.white(`• ${randomWallet}: ${chalk.green(ethers.formatUnits(balance, tokenDecimals))} ${tokenSymbol}`));
      }
      
    } catch (error) {
      if (error.message.includes('insufficient')) {
        console.error(chalk.red('\n❌ Error: Insufficient BNB or tokens'));
      } else {
        console.error(chalk.red('\n❌ Error:'), error.message);
      }
      throw error;
    }
    
  } catch (error) {
    console.error(chalk.red('\n❌ Test Failed:'), error.message);
    process.exit(1);
  }
}

// Run test
if (require.main === module) {
  testBatchAirdrop();
}

module.exports = testBatchAirdrop;
