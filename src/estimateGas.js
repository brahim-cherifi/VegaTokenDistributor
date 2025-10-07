const { ethers } = require('ethers');
const chalk = require('chalk');
const ora = require('ora');
const { config, tokenABI } = require('./config');
require('dotenv').config();

async function estimateGas() {
  console.log(chalk.cyan.bold('\n⛽ Gas Estimation Tool\n'));
  
  const spinner = ora('Connecting to BSC...').start();
  
  try {
    // Connect to BSC
    const provider = new ethers.JsonRpcProvider(config.network.rpcUrl);
    
    // Get current gas price
    const currentGasPrice = await provider.getFeeData();
    spinner.succeed('Connected to BSC');
    
    // Initialize wallet and contract
    if (!process.env.PRIVATE_KEY || process.env.PRIVATE_KEY === 'YOUR_PRIVATE_KEY_HERE') {
      throw new Error('Please set your private key in the .env file');
    }
    
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    const tokenContract = new ethers.Contract(config.token.address, tokenABI, wallet);
    
    // Get token decimals
    const tokenDecimals = await tokenContract.decimals();
    const tokenSymbol = await tokenContract.symbol();
    
    // Test recipient address (burn address)
    const testRecipient = '0x000000000000000000000000000000000000dEaD';
    const testAmount = ethers.parseUnits('1', tokenDecimals);
    
    console.log(chalk.cyan('\n📊 Current Network Conditions:'));
    console.log(chalk.white(`• Current gas price: ${chalk.bold(ethers.formatUnits(currentGasPrice.gasPrice, 'gwei'))} Gwei`));
    console.log(chalk.white(`• Max fee per gas: ${chalk.bold(ethers.formatUnits(currentGasPrice.maxFeePerGas || 0n, 'gwei'))} Gwei`));
    console.log(chalk.white(`• Priority fee: ${chalk.bold(ethers.formatUnits(currentGasPrice.maxPriorityFeePerGas || 0n, 'gwei'))} Gwei`));
    
    // Estimate gas for single transfer
    const estimateSpinner = ora('Estimating gas for single transfer...').start();
    
    let estimatedGas;
    try {
      estimatedGas = await tokenContract.transfer.estimateGas(testRecipient, testAmount);
      estimateSpinner.succeed('Gas estimation completed');
    } catch (error) {
      estimateSpinner.fail('Could not estimate gas (insufficient balance or approval)');
      // Use default estimate
      estimatedGas = 65000n;
      console.log(chalk.yellow(`Using default estimate: ${estimatedGas} units`));
    }
    
    // Calculate costs for different scenarios
    const scenarios = [
      { recipients: 100, name: 'Small Test' },
      { recipients: 1000, name: 'Medium Batch' },
      { recipients: 5000, name: 'Large Batch' },
      { recipients: 10000, name: 'Half Distribution' },
      { recipients: 20000, name: 'Full Distribution' }
    ];
    
    const gasPrices = [
      { price: '3', name: 'Low (3 Gwei)' },
      { price: '5', name: 'Standard (5 Gwei)' },
      { price: '10', name: 'Fast (10 Gwei)' },
      { price: ethers.formatUnits(currentGasPrice.gasPrice, 'gwei'), name: 'Current' }
    ];
    
    console.log(chalk.cyan('\n💰 Cost Estimation Table:'));
    console.log(chalk.white('Gas per transfer:', chalk.bold(estimatedGas.toString()), 'units'));
    
    // Create estimation table
    console.log(chalk.cyan('\n┌─────────────────────┬──────────────┬──────────────┬──────────────┬──────────────┐'));
    console.log(chalk.cyan('│ Recipients          │'), 
      chalk.white('Low (3 Gwei) │'),
      chalk.white('Std (5 Gwei) │'),
      chalk.white('Fast (10 Gwei)│'),
      chalk.white('Current      │')
    );
    console.log(chalk.cyan('├─────────────────────┼──────────────┼──────────────┼──────────────┼──────────────┤'));
    
    scenarios.forEach(scenario => {
      const row = [chalk.white(`│ ${scenario.recipients.toLocaleString().padEnd(19)} │`)];
      
      gasPrices.forEach(gasPrice => {
        const gasPriceWei = ethers.parseUnits(gasPrice.price, 'gwei');
        const totalGas = estimatedGas * BigInt(scenario.recipients);
        const totalCost = totalGas * gasPriceWei;
        const costBNB = parseFloat(ethers.formatEther(totalCost)).toFixed(4);
        row.push(` ${costBNB.padEnd(11)} │`);
      });
      
      console.log(row.join(''));
    });
    
    console.log(chalk.cyan('└─────────────────────┴──────────────┴──────────────┴──────────────┴──────────────┘'));
    
    // Calculate for configured settings
    const configuredGasPrice = ethers.parseUnits(config.gas.gasPrice, 'gwei');
    const totalGasFor20k = estimatedGas * 20000n;
    const totalCostFor20k = totalGasFor20k * configuredGasPrice;
    
    console.log(chalk.cyan('\n📋 With Your Current Configuration:'));
    console.log(chalk.white(`• Gas price: ${chalk.bold(config.gas.gasPrice)} Gwei`));
    console.log(chalk.white(`• Batch size: ${chalk.bold(config.airdrop.batchSize)} transfers`));
    console.log(chalk.white(`• Total batches: ${chalk.bold(Math.ceil(20000 / config.airdrop.batchSize))}`));
    console.log(chalk.white(`• Estimated total cost: ${chalk.bold(ethers.formatEther(totalCostFor20k))} BNB`));
    
    // Check current balance
    const bnbBalance = await provider.getBalance(wallet.address);
    const hasEnoughBNB = bnbBalance >= totalCostFor20k;
    
    console.log(chalk.cyan('\n💼 Wallet Status:'));
    console.log(chalk.white(`• Current BNB balance: ${chalk.bold(ethers.formatEther(bnbBalance))} BNB`));
    
    if (hasEnoughBNB) {
      const remaining = bnbBalance - totalCostFor20k;
      console.log(chalk.green(`✅ Sufficient BNB for gas fees`));
      console.log(chalk.white(`• Remaining after airdrop: ${chalk.bold(ethers.formatEther(remaining))} BNB`));
    } else {
      const needed = totalCostFor20k - bnbBalance;
      console.log(chalk.red(`❌ Insufficient BNB for gas fees`));
      console.log(chalk.white(`• Additional BNB needed: ${chalk.bold(ethers.formatEther(needed))} BNB`));
    }
    
    // Optimization suggestions
    console.log(chalk.cyan('\n💡 Optimization Tips:'));
    console.log(chalk.white('• Monitor BSCScan for low gas periods (usually late night/early morning UTC)'));
    console.log(chalk.white('• Consider using a MultiSender contract to batch transfers'));
    console.log(chalk.white('• Increase batch size if your RPC can handle it'));
    console.log(chalk.white('• Use multiple wallets to parallelize distribution'));
    
    // Time estimation
    const secondsPerTransfer = 3; // Approximate
    const totalSeconds = 20000 * secondsPerTransfer;
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    
    console.log(chalk.cyan('\n⏱️  Time Estimation:'));
    console.log(chalk.white(`• Estimated time for 20,000 transfers: ${chalk.bold(`${hours}h ${minutes}m`)}`));
    console.log(chalk.white('• This can be reduced with batch processing'));
    
  } catch (error) {
    spinner.fail(chalk.red('Error during gas estimation'));
    console.error(chalk.red('Error details:'), error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  estimateGas();
}

module.exports = estimateGas;
