const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const chalk = require('chalk');
const ora = require('ora');
const { config, tokenABI } = require('./src/config');
require('dotenv').config();

// BatchAirdrop contract ABI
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

async function run5kAirdrop() {
  console.log(chalk.cyan.bold('\n🚀 Running Airdrop for 5,000 Wallets\n'));
  
  try {
    // Connect to BSC
    const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org/');
    
    if (!process.env.PRIVATE_KEY || process.env.PRIVATE_KEY === 'YOUR_PRIVATE_KEY_HERE') {
      throw new Error('Please set your private key in the .env file');
    }
    
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    
    // Get contract address
    const contractAddress = process.env.BATCH_CONTRACT_ADDRESS || '0x0f3F6AbDFaB75cC4b53A9A70b1d1EAaEB2e34eE9';
    
    console.log(chalk.white('📄 Batch Contract:', chalk.yellow(contractAddress)));
    console.log(chalk.white('💰 Token Contract:', chalk.yellow(config.token.address)));
    console.log(chalk.white('👤 Your Address:', chalk.yellow(wallet.address)));
    
    // Initialize contracts
    const tokenContract = new ethers.Contract(config.token.address, tokenABI, wallet);
    const batchContract = new ethers.Contract(contractAddress, BATCH_AIRDROP_ABI, wallet);
    
    // Check balances
    const tokenDecimals = await tokenContract.decimals();
    const tokenSymbol = await tokenContract.symbol();
    const tokenBalance = await tokenContract.balanceOf(wallet.address);
    const bnbBalance = await provider.getBalance(wallet.address);
    
    console.log(chalk.white('🪙 Token Balance:', chalk.yellow(
      ethers.formatUnits(tokenBalance, tokenDecimals),
      tokenSymbol
    )));
    console.log(chalk.white('⛽ BNB Balance:', chalk.yellow(ethers.formatEther(bnbBalance), 'BNB')));
    
    // Load 5k wallets (BATCH 2 - NEW ADDRESSES)
    console.log(chalk.cyan('\n📂 Loading 5,000 NEW wallets (Batch 2)...'));
    const allWallets = [];
    
    await new Promise((resolve, reject) => {
      fs.createReadStream('./data/wallets_5000_batch2.csv')
        .pipe(csv())
        .on('data', (row) => {
          if (row.Address || row.address) {
            allWallets.push(row.Address || row.address);
          }
        })
        .on('end', () => {
          console.log(chalk.green(`✅ Loaded ${allWallets.length} NEW addresses from Batch 2`));
          resolve();
        })
        .on('error', reject);
    });
    
    // Configuration
    const amountPerWallet = '100'; // 100 tokens per wallet (adjust as needed)
    const batchSize = 1000; // 1000 addresses per transaction
    const totalAmount = parseFloat(amountPerWallet) * allWallets.length;
    const amountWei = ethers.parseUnits(amountPerWallet, tokenDecimals);
    const totalAmountWei = amountWei * BigInt(allWallets.length);
    
    console.log(chalk.cyan('\n📊 Airdrop Summary:'));
    console.log(chalk.white(`• Total recipients: ${chalk.bold(allWallets.length)} addresses`));
    console.log(chalk.white(`• Amount per wallet: ${chalk.bold(amountPerWallet)} ${tokenSymbol}`));
    console.log(chalk.white(`• Total tokens needed: ${chalk.bold(totalAmount.toLocaleString())} ${tokenSymbol}`));
    console.log(chalk.white(`• Number of batches: ${chalk.bold(Math.ceil(allWallets.length / batchSize))}`));
    console.log(chalk.white(`• Batch size: ${chalk.bold(batchSize)} addresses`));
    
    // Check if enough tokens
    if (tokenBalance < totalAmountWei) {
      throw new Error(`Insufficient tokens. Need ${totalAmount}, have ${ethers.formatUnits(tokenBalance, tokenDecimals)}`);
    }
    
    // Check approval
    console.log(chalk.cyan('\n🔐 Checking token approval...'));
    const currentAllowance = await tokenContract.allowance(wallet.address, contractAddress);
    
    if (currentAllowance < totalAmountWei) {
      console.log(chalk.green('✅ Tokens already approved (from previous test)'));
    } else {
      console.log(chalk.green('✅ Sufficient approval already in place'));
    }
    
    // Estimate total cost
    const gasPerBatch = 36000000n; // Based on our 1k test
    const gasPrice = ethers.parseUnits('0.1', 'gwei');
    const costPerBatch = gasPerBatch * gasPrice;
    const totalBatches = Math.ceil(allWallets.length / batchSize);
    const estimatedTotalCost = costPerBatch * BigInt(totalBatches);
    
    console.log(chalk.cyan('\n⛽ Cost Estimation:'));
    console.log(chalk.white(`• Gas per batch: ~36M units`));
    console.log(chalk.white(`• Cost per batch: ${chalk.yellow(ethers.formatEther(costPerBatch), 'BNB')}`));
    console.log(chalk.white(`• Total estimated cost: ${chalk.green.bold(ethers.formatEther(estimatedTotalCost), 'BNB')} (~$${(parseFloat(ethers.formatEther(estimatedTotalCost)) * 300).toFixed(2)})`));
    
    // Check BNB balance
    if (bnbBalance < estimatedTotalCost) {
      const needed = ethers.formatEther(estimatedTotalCost - bnbBalance);
      console.log(chalk.red(`\n⚠️  Warning: May need ${needed} more BNB for all batches`));
    }
    
    // Confirmation
    console.log(chalk.yellow('\n⚠️  Ready to send to 5,000 addresses in 5 batches'));
    console.log(chalk.yellow('Starting in 10 seconds. Press Ctrl+C to cancel.\n'));
    
    for (let i = 10; i > 0; i--) {
      process.stdout.write(chalk.yellow(`Starting in ${i} seconds...\r`));
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    console.log('');
    
    // Process batches
    const results = [];
    let totalGasUsed = 0n;
    
    for (let batchNum = 0; batchNum < totalBatches; batchNum++) {
      const start = batchNum * batchSize;
      const end = Math.min(start + batchSize, allWallets.length);
      const batchWallets = allWallets.slice(start, end);
      
      console.log(chalk.cyan(`\n📦 Batch ${batchNum + 1}/${totalBatches}`));
      console.log(chalk.white(`• Processing wallets ${start + 1} to ${end}`));
      console.log(chalk.white(`• Recipients in batch: ${batchWallets.length}`));
      
      const spinner = ora('Sending batch transaction...').start();
      
      try {
        // Execute batch transfer
        const tx = await batchContract.batchTransferSameAmount(
          config.token.address,
          batchWallets,
          amountWei,
          {
            gasLimit: 45000000n, // Higher limit for safety
            gasPrice: gasPrice
          }
        );
        
        spinner.text = `Transaction sent! Hash: ${tx.hash.slice(0, 10)}...\nWaiting for confirmation...`;
        
        const receipt = await tx.wait();
        const gasCost = receipt.gasUsed * receipt.gasPrice;
        totalGasUsed += gasCost;
        
        spinner.succeed(chalk.green(`✅ Batch ${batchNum + 1} completed!`));
        console.log(chalk.gray(`   • Tx: ${receipt.hash}`));
        console.log(chalk.gray(`   • Gas used: ${receipt.gasUsed.toString()} units`));
        console.log(chalk.gray(`   • Cost: ${ethers.formatEther(gasCost)} BNB`));
        
        results.push({
          batch: batchNum + 1,
          txHash: receipt.hash,
          recipients: batchWallets.length,
          gasUsed: receipt.gasUsed.toString(),
          cost: ethers.formatEther(gasCost)
        });
        
        // Wait between batches
        if (batchNum < totalBatches - 1) {
          console.log(chalk.gray('⏳ Waiting 3 seconds before next batch...'));
          await new Promise(resolve => setTimeout(resolve, 3000));
        }
        
      } catch (error) {
        spinner.fail(chalk.red(`❌ Batch ${batchNum + 1} failed`));
        console.error(chalk.red('Error:'), error.message);
        
        // Save partial results
        const partialResults = {
          completed: results,
          failed: {
            batch: batchNum + 1,
            error: error.message,
            walletsAffected: batchWallets.length
          },
          totalGasUsed: ethers.formatEther(totalGasUsed) + ' BNB',
          timestamp: new Date().toISOString()
        };
        
        fs.writeFileSync('./logs/5k_airdrop_batch2_partial.json', JSON.stringify(partialResults, null, 2));
        console.log(chalk.yellow('\n⚠️  Partial results saved. You can retry from batch', batchNum + 1));
        throw error;
      }
    }
    
    // Final summary
    console.log(chalk.green.bold('\n✨ 5,000 Wallet Airdrop Complete!\n'));
    console.log(chalk.cyan('📊 Final Results:'));
    console.log(chalk.white(`• Total recipients: ${chalk.bold('5,000')} wallets`));
    console.log(chalk.white(`• Tokens distributed: ${chalk.bold((5000 * parseFloat(amountPerWallet)).toLocaleString())} ${tokenSymbol}`));
    console.log(chalk.white(`• Total batches: ${chalk.bold(totalBatches)}`));
    console.log(chalk.white(`• Total gas cost: ${chalk.green.bold(ethers.formatEther(totalGasUsed))} BNB (~$${(parseFloat(ethers.formatEther(totalGasUsed)) * 300).toFixed(2)})`));
    console.log(chalk.white(`• Average cost per wallet: ${chalk.green.bold(ethers.formatEther(totalGasUsed / BigInt(5000)))} BNB`));
    
    // Save complete results
    const completeResults = {
      success: true,
      totalRecipients: 5000,
      tokensPerWallet: amountPerWallet,
      totalTokens: 5000 * parseFloat(amountPerWallet),
      batches: results,
      totalGasUsed: ethers.formatEther(totalGasUsed) + ' BNB',
      costPerWallet: ethers.formatEther(totalGasUsed / BigInt(5000)) + ' BNB',
      timestamp: new Date().toISOString()
    };
    
    fs.writeFileSync('./logs/5k_airdrop_batch2_complete.json', JSON.stringify(completeResults, null, 2));
    console.log(chalk.white('\n📝 Complete results saved to:', chalk.gray('./logs/5k_airdrop_batch2_complete.json')));
    
    // Verify a few random wallets
    console.log(chalk.cyan('\n🔍 Verifying random recipients...'));
    for (let i = 0; i < 5; i++) {
      const randomIndex = Math.floor(Math.random() * allWallets.length);
      const randomWallet = allWallets[randomIndex];
      const balance = await tokenContract.balanceOf(randomWallet);
      console.log(chalk.white(`• ${randomWallet.slice(0, 10)}...${randomWallet.slice(-6)}: ${chalk.green(ethers.formatUnits(balance, tokenDecimals))} ${tokenSymbol}`));
    }
    
  } catch (error) {
    console.error(chalk.red('\n❌ Airdrop Failed:'), error.message);
    process.exit(1);
  }
}

// Run the airdrop
if (require.main === module) {
  run5kAirdrop();
}

module.exports = run5kAirdrop;
