const { ethers } = require('ethers');
const chalk = require('chalk');
const { config, tokenABI } = require('./config');
require('dotenv').config();

async function checkBalance() {
  console.log(chalk.cyan.bold('\n💰 Balance Checker\n'));
  
  try {
    // Connect to BSC
    const provider = new ethers.JsonRpcProvider(config.network.rpcUrl);
    
    // Initialize wallet
    if (!process.env.PRIVATE_KEY || process.env.PRIVATE_KEY === 'YOUR_PRIVATE_KEY_HERE') {
      throw new Error('Please set your private key in the .env file');
    }
    
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    
    // Check BNB balance
    const bnbBalance = await provider.getBalance(wallet.address);
    
    // Initialize token contract
    const tokenContract = new ethers.Contract(config.token.address, tokenABI, provider);
    
    // Get token info
    const tokenName = await tokenContract.name();
    const tokenSymbol = await tokenContract.symbol();
    const tokenDecimals = await tokenContract.decimals();
    const tokenBalance = await tokenContract.balanceOf(wallet.address);
    const totalSupply = await tokenContract.totalSupply();
    
    // Display results
    console.log(chalk.white('📍 Wallet Address:', chalk.yellow(wallet.address)));
    console.log(chalk.white('🌐 Network:', chalk.yellow(config.network.name)));
    console.log(chalk.white('🔗 Explorer:', chalk.blue(`${config.network.explorer}/address/${wallet.address}`)));
    
    console.log(chalk.cyan('\n💎 BNB Balance:'));
    console.log(chalk.white(`• Balance: ${chalk.bold(ethers.formatEther(bnbBalance))} BNB`));
    console.log(chalk.white(`• Wei: ${chalk.gray(bnbBalance.toString())}`));
    
    console.log(chalk.cyan('\n🪙 Token Information:'));
    console.log(chalk.white(`• Name: ${chalk.bold(tokenName)}`));
    console.log(chalk.white(`• Symbol: ${chalk.bold(tokenSymbol)}`));
    console.log(chalk.white(`• Decimals: ${chalk.bold(tokenDecimals)}`));
    console.log(chalk.white(`• Contract: ${chalk.yellow(config.token.address)}`));
    console.log(chalk.white(`• Total Supply: ${chalk.bold(ethers.formatUnits(totalSupply, tokenDecimals))} ${tokenSymbol}`));
    
    console.log(chalk.cyan('\n💰 Token Balance:'));
    console.log(chalk.white(`• Balance: ${chalk.bold(ethers.formatUnits(tokenBalance, tokenDecimals))} ${tokenSymbol}`));
    console.log(chalk.white(`• Raw: ${chalk.gray(tokenBalance.toString())}`));
    
    // Calculate airdrop capacity
    const tokensPerWallet = parseFloat(config.airdrop.tokensPerWallet);
    const maxRecipients = Math.floor(
      parseFloat(ethers.formatUnits(tokenBalance, tokenDecimals)) / tokensPerWallet
    );
    
    console.log(chalk.cyan('\n📊 Airdrop Capacity:'));
    console.log(chalk.white(`• Tokens per wallet: ${chalk.bold(tokensPerWallet)} ${tokenSymbol}`));
    console.log(chalk.white(`• Maximum recipients: ${chalk.bold(maxRecipients.toLocaleString())} wallets`));
    
    // Estimate gas costs
    const estimatedGasPerTx = 65000n; // Approximate gas for token transfer
    const currentGasPrice = '0.1'; // Current BSC gas price
    const gasPrice = ethers.parseUnits(currentGasPrice, 'gwei');
    const costPerTx = estimatedGasPerTx * gasPrice;
    const totalGasCost = costPerTx * BigInt(20000); // For 20k wallets
    
    console.log(chalk.cyan('\n⛽ Estimated Gas Costs (for 20,000 wallets):'));
    console.log(chalk.white(`• Gas price: ${chalk.bold(currentGasPrice)} Gwei`));
    console.log(chalk.white(`• Gas per transfer: ${chalk.bold('~65,000')} units`));
    console.log(chalk.white(`• Cost per transfer: ${chalk.bold(ethers.formatEther(costPerTx))} BNB`));
    console.log(chalk.white(`• Total gas cost: ${chalk.bold(ethers.formatEther(totalGasCost))} BNB`));
    
    // Check if sufficient BNB for gas
    if (bnbBalance < totalGasCost) {
      const needed = ethers.formatEther(totalGasCost - bnbBalance);
      console.log(chalk.red(`\n⚠️  Insufficient BNB for gas! Need ${needed} more BNB`));
    } else {
      console.log(chalk.green('\n✅ Sufficient BNB balance for gas fees'));
    }
    
    // Check if sufficient tokens
    if (maxRecipients < 20000) {
      const needed = (20000 - maxRecipients) * tokensPerWallet;
      console.log(chalk.red(`⚠️  Insufficient tokens! Need ${needed} more ${tokenSymbol}`));
    } else {
      console.log(chalk.green(`✅ Sufficient token balance for 20,000 recipients`));
    }
    
  } catch (error) {
    console.error(chalk.red('❌ Error:'), error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  checkBalance();
}

module.exports = checkBalance;
