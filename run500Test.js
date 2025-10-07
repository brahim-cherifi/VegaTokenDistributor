const { ethers } = require('ethers');
const fs = require('fs');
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

async function run500Test() {
  console.log(chalk.cyan.bold('\n🧪 Testing with 500 More Wallets (Optimized for Low BNB)\n'));
  
  try {
    // Connect to BSC
    const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org/');
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    const contractAddress = '0x0f3F6AbDFaB75cC4b53A9A70b1d1EAaEB2e34eE9';
    
    // Initialize contracts
    const tokenContract = new ethers.Contract(config.token.address, tokenABI, wallet);
    const batchContract = new ethers.Contract(contractAddress, BATCH_AIRDROP_ABI, wallet);
    
    // Check balances
    const tokenDecimals = await tokenContract.decimals();
    const tokenSymbol = await tokenContract.symbol();
    const tokenBalance = await tokenContract.balanceOf(wallet.address);
    const bnbBalance = await provider.getBalance(wallet.address);
    
    console.log(chalk.white('💰 BNB Balance:', chalk.yellow(ethers.formatEther(bnbBalance), 'BNB')));
    console.log(chalk.white('🪙 Token Balance:', chalk.yellow(
      ethers.formatUnits(tokenBalance, tokenDecimals),
      tokenSymbol
    )));
    
    // Load first 500 wallets from the 5k list
    console.log(chalk.cyan('\n📂 Loading 500 wallets...'));
    const wallets = [];
    
    await new Promise((resolve, reject) => {
      fs.createReadStream('./data/wallets_5000.csv')
        .pipe(csv())
        .on('data', (row) => {
          if (wallets.length < 500 && (row.Address || row.address)) {
            wallets.push(row.Address || row.address);
          }
        })
        .on('end', () => {
          console.log(chalk.green(`✅ Loaded ${wallets.length} addresses`));
          resolve();
        })
        .on('error', reject);
    });
    
    // Configuration - smaller amount to save gas
    const amountPerWallet = '10'; // 10 tokens per wallet
    const amountWei = ethers.parseUnits(amountPerWallet, tokenDecimals);
    
    console.log(chalk.cyan('\n📊 Test Summary:'));
    console.log(chalk.white(`• Recipients: ${chalk.bold(wallets.length)} addresses`));
    console.log(chalk.white(`• Amount per wallet: ${chalk.bold(amountPerWallet)} ${tokenSymbol}`));
    console.log(chalk.white(`• Total tokens: ${chalk.bold((wallets.length * parseFloat(amountPerWallet)).toLocaleString())} ${tokenSymbol}`));
    
    // Estimate gas with actual call
    console.log(chalk.cyan('\n⛽ Estimating gas...'));
    const estimatedGas = await batchContract.batchTransferSameAmount.estimateGas(
      config.token.address,
      wallets,
      amountWei
    );
    
    const gasLimit = estimatedGas * 110n / 100n; // Only 10% buffer
    const gasPrice = ethers.parseUnits('0.05', 'gwei'); // Current low gas price
    const estimatedCost = gasLimit * gasPrice;
    
    console.log(chalk.white(`• Estimated gas: ${estimatedGas.toString()} units`));
    console.log(chalk.white(`• Gas limit: ${gasLimit.toString()} units`));
    console.log(chalk.white(`• Gas price: 0.05 Gwei`));
    console.log(chalk.white(`• Estimated cost: ${chalk.green.bold(ethers.formatEther(estimatedCost))} BNB`));
    
    // Check if enough BNB
    if (bnbBalance < estimatedCost) {
      throw new Error(`Insufficient BNB. Need ${ethers.formatEther(estimatedCost)}, have ${ethers.formatEther(bnbBalance)}`);
    }
    
    console.log(chalk.green(`\n✅ Sufficient BNB for this batch`));
    console.log(chalk.yellow('\nSending in 5 seconds... Press Ctrl+C to cancel.\n'));
    
    for (let i = 5; i > 0; i--) {
      process.stdout.write(chalk.yellow(`Starting in ${i} seconds...\r`));
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // Execute transfer
    const spinner = ora('Sending batch transfer to 500 addresses...').start();
    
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
    const actualCost = receipt.gasUsed * receipt.gasPrice;
    
    spinner.succeed(chalk.green.bold('✅ Batch transfer completed!'));
    
    // Display results
    console.log(chalk.green.bold('\n🎉 500 Wallet Airdrop Successful!\n'));
    console.log(chalk.white('📊 Results:'));
    console.log(chalk.white(`• Transaction: ${chalk.cyan(receipt.hash)}`));
    console.log(chalk.white(`• Gas used: ${receipt.gasUsed.toString()} units`));
    console.log(chalk.white(`• Actual cost: ${chalk.green.bold(ethers.formatEther(actualCost))} BNB`));
    console.log(chalk.white(`• Cost per wallet: ${chalk.green(ethers.formatEther(actualCost / BigInt(wallets.length)))} BNB`));
    
    // Check remaining balance
    const newBalance = await provider.getBalance(wallet.address);
    console.log(chalk.white(`\n💰 Remaining BNB: ${chalk.yellow(ethers.formatEther(newBalance))} BNB`));
    
    // Calculate how many more wallets we can do
    const costPer500 = actualCost;
    const possibleBatches = newBalance / costPer500;
    const possibleWallets = Math.floor(Number(possibleBatches)) * 500;
    
    console.log(chalk.cyan(`\n💡 With remaining balance, you can airdrop to approximately ${chalk.bold(possibleWallets)} more wallets`));
    console.log(chalk.yellow(`   Or add 0.01 BNB to complete all 5,000 wallets`));
    
    // Save results
    const results = {
      success: true,
      transactionHash: receipt.hash,
      recipients: wallets.length,
      gasUsed: receipt.gasUsed.toString(),
      cost: ethers.formatEther(actualCost) + ' BNB',
      remainingBNB: ethers.formatEther(newBalance) + ' BNB',
      timestamp: new Date().toISOString()
    };
    
    fs.writeFileSync('./logs/500_test_result.json', JSON.stringify(results, null, 2));
    console.log(chalk.white('\n📝 Results saved to:', chalk.gray('./logs/500_test_result.json')));
    
  } catch (error) {
    console.error(chalk.red('\n❌ Error:'), error.message);
    process.exit(1);
  }
}

// Run test
if (require.main === module) {
  run500Test();
}

module.exports = run500Test;
