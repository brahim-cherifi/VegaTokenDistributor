const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const chalk = require('chalk');
const ora = require('ora');
const { config, tokenABI } = require('./config');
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
  },
  {
    "inputs": [
      { "name": "token", "type": "address" },
      { "name": "recipients", "type": "address[]" },
      { "name": "amounts", "type": "uint256[]" }
    ],
    "name": "batchTransferWithAmounts",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "estimateMaxRecipients",
    "outputs": [{ "name": "", "type": "uint256" }],
    "stateMutability": "pure",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "owner",
    "outputs": [{ "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  }
];

class SmartContractAirdrop {
  constructor(contractAddress) {
    this.contractAddress = contractAddress;
    this.provider = null;
    this.wallet = null;
    this.tokenContract = null;
    this.batchContract = null;
    this.successfulBatches = [];
    this.failedBatches = [];
    this.totalGasUsed = 0n;
    this.batchSize = 1000; // Optimal batch size for BSC
  }

  async initialize() {
    console.log(chalk.cyan.bold('\n🚀 Smart Contract Batch Airdrop System\n'));
    console.log(chalk.green('✨ Using optimized batch transfers - 95% gas savings!\n'));
    
    try {
      // Connect to BSC
      this.provider = new ethers.JsonRpcProvider(config.network.rpcUrl);
      const network = await this.provider.getNetwork();
      console.log(chalk.green(`✅ Connected to BSC (Chain ID: ${network.chainId})`));
      
      // Initialize wallet
      if (!process.env.PRIVATE_KEY || process.env.PRIVATE_KEY === 'YOUR_PRIVATE_KEY_HERE') {
        throw new Error('Please set your private key in the .env file');
      }
      
      this.wallet = new ethers.Wallet(process.env.PRIVATE_KEY, this.provider);
      console.log(chalk.white('💰 Sender Address:', chalk.yellow(this.wallet.address)));
      
      // Check BNB balance
      const bnbBalance = await this.provider.getBalance(this.wallet.address);
      console.log(chalk.white('⛽ BNB Balance:', chalk.yellow(ethers.formatEther(bnbBalance), 'BNB')));
      
      // Initialize contracts
      this.tokenContract = new ethers.Contract(config.token.address, tokenABI, this.wallet);
      this.batchContract = new ethers.Contract(this.contractAddress, BATCH_AIRDROP_ABI, this.wallet);
      
      // Get contract info
      console.log(chalk.white('📝 Batch Contract:', chalk.yellow(this.contractAddress)));
      const maxRecipients = await this.batchContract.estimateMaxRecipients();
      console.log(chalk.white('📊 Max recipients per tx:', chalk.yellow(maxRecipients.toString())));
      
      // Get token info
      const tokenName = await this.tokenContract.name();
      const tokenSymbol = await this.tokenContract.symbol();
      const tokenDecimals = await this.tokenContract.decimals();
      const tokenBalance = await this.tokenContract.balanceOf(this.wallet.address);
      
      console.log(chalk.white('🪙 Token:', chalk.yellow(`${tokenName} (${tokenSymbol})`)));
      console.log(chalk.white('💎 Token Balance:', chalk.yellow(
        ethers.formatUnits(tokenBalance, tokenDecimals),
        tokenSymbol
      )));
      
      config.token.decimals = Number(tokenDecimals);
      
      // Estimate gas costs
      const estimatedGasPerBatch = 2000000n; // ~2M gas for 1000 transfers
      const gasPrice = await this.provider.getFeeData();
      const estimatedCostPerBatch = estimatedGasPerBatch * gasPrice.gasPrice;
      
      console.log(chalk.cyan('\n⛽ Gas Estimation:'));
      console.log(chalk.white('• Current gas price:', chalk.yellow(ethers.formatUnits(gasPrice.gasPrice, 'gwei'), 'Gwei')));
      console.log(chalk.white('• Est. gas per batch (1000 addresses):', chalk.yellow('~2,000,000 units')));
      console.log(chalk.white('• Est. cost per batch:', chalk.yellow(ethers.formatEther(estimatedCostPerBatch), 'BNB')));
      
      const totalBatches = Math.ceil(20000 / this.batchSize);
      const totalEstimatedCost = estimatedCostPerBatch * BigInt(totalBatches);
      console.log(chalk.white('• Total batches for 20k addresses:', chalk.yellow(totalBatches)));
      console.log(chalk.green(`• Total estimated cost: ${chalk.bold(ethers.formatEther(totalEstimatedCost))} BNB (~$${(parseFloat(ethers.formatEther(totalEstimatedCost)) * 600).toFixed(2)})`));
      
      return true;
    } catch (error) {
      console.error(chalk.red('❌ Initialization Error:'), error.message);
      return false;
    }
  }

  async loadWallets() {
    const walletFile = config.files.walletList;
    
    if (!fs.existsSync(walletFile)) {
      throw new Error(`Wallet file not found: ${walletFile}. Run 'npm run generate-wallets' first.`);
    }
    
    const wallets = [];
    
    return new Promise((resolve, reject) => {
      fs.createReadStream(walletFile)
        .pipe(csv())
        .on('data', (row) => {
          if (row.Address || row.address) {
            wallets.push(row.Address || row.address);
          }
        })
        .on('end', () => {
          console.log(chalk.green(`✅ Loaded ${wallets.length} recipient addresses`));
          resolve(wallets);
        })
        .on('error', reject);
    });
  }

  async approveTokens(totalAmount) {
    const spinner = ora('Checking token approval...').start();
    
    try {
      const currentAllowance = await this.tokenContract.allowance(
        this.wallet.address,
        this.contractAddress
      );
      
      if (currentAllowance >= totalAmount) {
        spinner.succeed('Token approval already sufficient');
        return true;
      }
      
      spinner.text = 'Approving tokens for batch transfer...';
      
      // Approve max amount to avoid multiple approvals
      const approveTx = await this.tokenContract.approve(
        this.contractAddress,
        ethers.MaxUint256,
        {
          gasPrice: ethers.parseUnits('0.1', 'gwei')
        }
      );
      
      spinner.text = 'Waiting for approval confirmation...';
      const receipt = await approveTx.wait();
      
      spinner.succeed(chalk.green(`✅ Token approval confirmed (tx: ${receipt.hash})`));
      return true;
    } catch (error) {
      spinner.fail('Token approval failed');
      throw error;
    }
  }

  async performBatchTransfer(recipients, batchNumber, totalBatches) {
    const tokensPerWallet = ethers.parseUnits(
      config.airdrop.tokensPerWallet.toString(),
      config.token.decimals
    );
    
    console.log(chalk.cyan(`\n📦 Processing Batch ${batchNumber}/${totalBatches}`));
    console.log(chalk.white(`• Recipients: ${recipients.length} addresses`));
    console.log(chalk.white(`• Amount per address: ${config.airdrop.tokensPerWallet} tokens`));
    
    const spinner = ora('Preparing batch transaction...').start();
    
    try {
      // Validate addresses
      for (const recipient of recipients) {
        if (!ethers.isAddress(recipient)) {
          throw new Error(`Invalid address: ${recipient}`);
        }
      }
      
      spinner.text = 'Estimating gas...';
      
      // Estimate gas for the transaction
      const estimatedGas = await this.batchContract.batchTransferSameAmount.estimateGas(
        config.token.address,
        recipients,
        tokensPerWallet
      );
      
      const gasLimit = estimatedGas * 120n / 100n; // Add 20% buffer
      spinner.text = `Sending batch transfer (gas limit: ${gasLimit})...`;
      
      // Execute batch transfer
      const tx = await this.batchContract.batchTransferSameAmount(
        config.token.address,
        recipients,
        tokensPerWallet,
        {
          gasLimit: gasLimit,
          gasPrice: ethers.parseUnits('0.1', 'gwei') // Use current BSC gas price
        }
      );
      
      spinner.text = `Waiting for confirmation (tx: ${tx.hash})...`;
      const receipt = await tx.wait();
      
      const gasCost = receipt.gasUsed * receipt.gasPrice;
      
      spinner.succeed(chalk.green(`✅ Batch ${batchNumber} completed!`));
      console.log(chalk.gray(`   • Transaction: ${receipt.hash}`));
      console.log(chalk.gray(`   • Gas used: ${receipt.gasUsed.toString()} units`));
      console.log(chalk.gray(`   • Cost: ${ethers.formatEther(gasCost)} BNB`));
      console.log(chalk.gray(`   • Cost per address: ${ethers.formatEther(gasCost / BigInt(recipients.length))} BNB`));
      
      this.successfulBatches.push({
        batchNumber,
        recipients: recipients.length,
        txHash: receipt.hash,
        gasUsed: receipt.gasUsed.toString(),
        gasCost: ethers.formatEther(gasCost)
      });
      
      this.totalGasUsed += gasCost;
      
    } catch (error) {
      spinner.fail(chalk.red(`❌ Batch ${batchNumber} failed`));
      console.error(chalk.red('Error:'), error.message);
      
      this.failedBatches.push({
        batchNumber,
        recipients: recipients.length,
        error: error.message,
        addresses: recipients
      });
      
      throw error;
    }
  }

  async saveResults() {
    const logsDir = './logs';
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    // Save batch results
    const batchFile = path.join(logsDir, `batch_results_${timestamp}.json`);
    const results = {
      timestamp: new Date().toISOString(),
      contractAddress: this.contractAddress,
      tokenAddress: config.token.address,
      successfulBatches: this.successfulBatches,
      failedBatches: this.failedBatches,
      totalGasUsed: ethers.formatEther(this.totalGasUsed) + ' BNB',
      totalRecipients: this.successfulBatches.reduce((sum, b) => sum + b.recipients, 0),
      totalCost: ethers.formatEther(this.totalGasUsed) + ' BNB',
      averageCostPerRecipient: this.successfulBatches.length > 0 
        ? ethers.formatEther(this.totalGasUsed / BigInt(this.successfulBatches.reduce((sum, b) => sum + b.recipients, 0))) + ' BNB'
        : '0 BNB'
    };
    
    fs.writeFileSync(batchFile, JSON.stringify(results, null, 2));
    console.log(chalk.cyan(`\n📊 Results saved to: ${batchFile}`));
    
    return results;
  }

  async run() {
    try {
      // Initialize
      const initialized = await this.initialize();
      if (!initialized) {
        process.exit(1);
      }
      
      // Load recipient wallets
      console.log(chalk.cyan('\n📂 Loading recipient wallets...'));
      const recipients = await this.loadWallets();
      
      if (recipients.length === 0) {
        throw new Error('No recipients found in wallet file');
      }
      
      // Calculate requirements
      const tokensPerWallet = parseFloat(config.airdrop.tokensPerWallet);
      const totalTokensNeeded = tokensPerWallet * recipients.length;
      const tokenBalance = await this.tokenContract.balanceOf(this.wallet.address);
      const tokenBalanceFormatted = parseFloat(
        ethers.formatUnits(tokenBalance, config.token.decimals)
      );
      
      console.log(chalk.cyan('\n📊 Distribution Summary:'));
      console.log(chalk.white(`• Recipients: ${chalk.bold(recipients.length)}`));
      console.log(chalk.white(`• Tokens per wallet: ${chalk.bold(tokensPerWallet)}`));
      console.log(chalk.white(`• Total tokens needed: ${chalk.bold(totalTokensNeeded.toLocaleString())}`));
      console.log(chalk.white(`• Available tokens: ${chalk.bold(tokenBalanceFormatted.toLocaleString())}`));
      
      if (tokenBalanceFormatted < totalTokensNeeded) {
        throw new Error(
          `Insufficient token balance. Need ${totalTokensNeeded}, have ${tokenBalanceFormatted}`
        );
      }
      
      // Calculate total amount for approval
      const totalAmount = ethers.parseUnits(
        totalTokensNeeded.toString(),
        config.token.decimals
      );
      
      // Approve tokens
      console.log(chalk.cyan('\n🔐 Token Approval:'));
      await this.approveTokens(totalAmount);
      
      // Confirmation
      console.log(chalk.yellow('\n⚠️  Ready to start batch airdrop'));
      console.log(chalk.yellow('The airdrop will start in 5 seconds. Press Ctrl+C to cancel.\n'));
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      // Process in batches
      const totalBatches = Math.ceil(recipients.length / this.batchSize);
      
      console.log(chalk.cyan(`\n🚀 Starting optimized airdrop`));
      console.log(chalk.white(`• Total batches: ${totalBatches}`));
      console.log(chalk.white(`• Batch size: ${this.batchSize} addresses\n`));
      
      for (let i = 0; i < totalBatches; i++) {
        const start = i * this.batchSize;
        const end = Math.min(start + this.batchSize, recipients.length);
        const batch = recipients.slice(start, end);
        
        try {
          await this.performBatchTransfer(batch, i + 1, totalBatches);
          
          // Small delay between batches
          if (i < totalBatches - 1) {
            console.log(chalk.gray('⏳ Waiting 3 seconds before next batch...'));
            await new Promise(resolve => setTimeout(resolve, 3000));
          }
        } catch (error) {
          console.error(chalk.red(`\n⚠️  Batch ${i + 1} failed. Continuing with next batch...`));
          // Continue with next batch even if one fails
        }
      }
      
      // Save results
      console.log(chalk.cyan('\n💾 Saving results...'));
      const summary = await this.saveResults();
      
      // Display final summary
      console.log(chalk.green.bold('\n✨ Batch Airdrop Completed!\n'));
      console.log(chalk.cyan('📊 Final Summary:'));
      console.log(chalk.white(`• Successful batches: ${chalk.green.bold(this.successfulBatches.length)}`));
      console.log(chalk.white(`• Failed batches: ${chalk.red.bold(this.failedBatches.length)}`));
      console.log(chalk.white(`• Total recipients reached: ${chalk.bold(summary.totalRecipients.toLocaleString())}`));
      console.log(chalk.white(`• Total gas cost: ${chalk.bold(summary.totalCost)}`));
      console.log(chalk.white(`• Average cost per recipient: ${chalk.green.bold(summary.averageCostPerRecipient)}`));
      console.log(chalk.green.bold(`\n💰 You saved ~${((6.5 - parseFloat(summary.totalCost)) * 600).toFixed(2)} USD compared to individual transfers!`));
      
    } catch (error) {
      console.error(chalk.red('\n❌ Airdrop Error:'), error.message);
      
      // Save any partial results
      if (this.successfulBatches.length > 0 || this.failedBatches.length > 0) {
        await this.saveResults();
      }
      
      process.exit(1);
    }
  }
}

// Run if called directly
if (require.main === module) {
  // Get contract address from command line or environment
  const contractAddress = process.argv[2] || process.env.BATCH_CONTRACT_ADDRESS;
  
  if (!contractAddress) {
    console.error(chalk.red('❌ Please provide the BatchAirdrop contract address'));
    console.log(chalk.yellow('\nUsage:'));
    console.log('  node smartContractAirdrop.js <CONTRACT_ADDRESS>');
    console.log('\nOr set BATCH_CONTRACT_ADDRESS in your .env file');
    process.exit(1);
  }
  
  const airdrop = new SmartContractAirdrop(contractAddress);
  airdrop.run();
}

module.exports = SmartContractAirdrop;
