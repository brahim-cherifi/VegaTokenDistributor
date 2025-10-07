const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const chalk = require('chalk');
const ora = require('ora');
const cliProgress = require('cli-progress');
const { config, tokenABI } = require('./config');
require('dotenv').config();

class TokenAirdrop {
  constructor() {
    this.provider = null;
    this.wallet = null;
    this.tokenContract = null;
    this.successfulTransfers = [];
    this.failedTransfers = [];
    this.totalGasUsed = 0n;
  }

  async initialize() {
    console.log(chalk.cyan.bold('\n🚀 Vega Token Airdrop System\n'));
    console.log(chalk.white('📍 Token Address:', chalk.yellow(config.token.address)));
    console.log(chalk.white('🌐 Network:', chalk.yellow(config.network.name)));
    
    try {
      // Connect to BSC
      this.provider = new ethers.JsonRpcProvider(config.network.rpcUrl);
      
      // Check network connection
      const network = await this.provider.getNetwork();
      console.log(chalk.green(`✅ Connected to BSC (Chain ID: ${network.chainId})`));
      
      // Initialize wallet
      if (!process.env.PRIVATE_KEY || process.env.PRIVATE_KEY === 'YOUR_PRIVATE_KEY_HERE') {
        throw new Error('Please set your private key in the .env file');
      }
      
      this.wallet = new ethers.Wallet(process.env.PRIVATE_KEY, this.provider);
      console.log(chalk.white('💰 Sender Address:', chalk.yellow(this.wallet.address)));
      
      // Check BNB balance for gas
      const bnbBalance = await this.provider.getBalance(this.wallet.address);
      console.log(chalk.white('⛽ BNB Balance:', chalk.yellow(ethers.formatEther(bnbBalance), 'BNB')));
      
      if (bnbBalance < ethers.parseEther('0.1')) {
        console.log(chalk.yellow('⚠️  Warning: Low BNB balance. You might not have enough for gas fees.'));
      }
      
      // Initialize token contract
      this.tokenContract = new ethers.Contract(config.token.address, tokenABI, this.wallet);
      
      // Get token info
      const tokenName = await this.tokenContract.name();
      const tokenSymbol = await this.tokenContract.symbol();
      const tokenDecimals = await this.tokenContract.decimals();
      const tokenBalance = await this.tokenContract.balanceOf(this.wallet.address);
      
      console.log(chalk.white('🪙 Token:', chalk.yellow(`${tokenName} (${tokenSymbol})`)));
      console.log(chalk.white('📊 Token Balance:', chalk.yellow(
        ethers.formatUnits(tokenBalance, tokenDecimals),
        tokenSymbol
      )));
      
      // Store decimals for later use
      config.token.decimals = Number(tokenDecimals);
      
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

  async performBatchTransfer(recipients, batchNumber, totalBatches) {
    const tokensPerWallet = ethers.parseUnits(
      config.airdrop.tokensPerWallet.toString(),
      config.token.decimals
    );
    
    console.log(chalk.cyan(`\n📦 Processing Batch ${batchNumber}/${totalBatches}`));
    console.log(chalk.white(`Recipients in batch: ${recipients.length}`));
    
    const progressBar = new cliProgress.SingleBar({
      format: 'Progress |' + chalk.cyan('{bar}') + '| {percentage}% | {value}/{total} Transfers',
      barCompleteChar: '\u2588',
      barIncompleteChar: '\u2591',
      hideCursor: true
    });
    
    progressBar.start(recipients.length, 0);
    
    for (let i = 0; i < recipients.length; i++) {
      const recipient = recipients[i];
      
      try {
        // Check recipient is valid address
        if (!ethers.isAddress(recipient)) {
          throw new Error(`Invalid address: ${recipient}`);
        }
        
        // Perform transfer
        const tx = await this.tokenContract.transfer(recipient, tokensPerWallet, {
          gasPrice: ethers.parseUnits(config.gas.gasPrice || '0.1', 'gwei'),
          gasLimit: config.gas.gasLimit
        });
        
        // Wait for confirmation
        const receipt = await tx.wait();
        
        this.successfulTransfers.push({
          recipient,
          amount: ethers.formatUnits(tokensPerWallet, config.token.decimals),
          txHash: receipt.hash,
          gasUsed: receipt.gasUsed.toString()
        });
        
        this.totalGasUsed += receipt.gasUsed * receipt.gasPrice;
        
      } catch (error) {
        this.failedTransfers.push({
          recipient,
          error: error.message,
          timestamp: new Date().toISOString()
        });
      }
      
      progressBar.update(i + 1);
      
      // Small delay to avoid rate limiting
      if (i % 10 === 0 && i > 0) {
        await this.delay(100);
      }
    }
    
    progressBar.stop();
    
    console.log(chalk.green(`✅ Batch ${batchNumber} completed`));
    console.log(chalk.white(`• Successful: ${chalk.green(this.successfulTransfers.length)}`));
    console.log(chalk.white(`• Failed: ${chalk.red(this.failedTransfers.length)}`));
  }

  async performMultiSendBatch(recipients, batchNumber, totalBatches) {
    // Alternative method using a single transaction for multiple transfers
    // This requires a MultiSend contract to be deployed
    console.log(chalk.yellow('⚠️  Multi-send requires a special contract. Using individual transfers instead.'));
    return this.performBatchTransfer(recipients, batchNumber, totalBatches);
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async saveResults() {
    const logsDir = './logs';
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    // Save successful transfers
    if (this.successfulTransfers.length > 0) {
      const successFile = path.join(logsDir, `success_${timestamp}.json`);
      fs.writeFileSync(successFile, JSON.stringify(this.successfulTransfers, null, 2));
      console.log(chalk.green(`\n✅ Successful transfers saved to: ${successFile}`));
    }
    
    // Save failed transfers
    if (this.failedTransfers.length > 0) {
      const failFile = path.join(logsDir, `failed_${timestamp}.json`);
      fs.writeFileSync(failFile, JSON.stringify(this.failedTransfers, null, 2));
      console.log(chalk.yellow(`⚠️  Failed transfers saved to: ${failFile}`));
    }
    
    // Save summary
    const summary = {
      timestamp: new Date().toISOString(),
      tokenAddress: config.token.address,
      totalRecipients: this.successfulTransfers.length + this.failedTransfers.length,
      successful: this.successfulTransfers.length,
      failed: this.failedTransfers.length,
      tokensPerWallet: config.airdrop.tokensPerWallet,
      totalTokensDistributed: (this.successfulTransfers.length * parseFloat(config.airdrop.tokensPerWallet)).toString(),
      totalGasUsed: ethers.formatEther(this.totalGasUsed) + ' BNB',
      senderAddress: this.wallet.address
    };
    
    const summaryFile = path.join(logsDir, `summary_${timestamp}.json`);
    fs.writeFileSync(summaryFile, JSON.stringify(summary, null, 2));
    console.log(chalk.cyan(`📊 Summary saved to: ${summaryFile}`));
    
    return summary;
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
      console.log(chalk.white(`• Total tokens needed: ${chalk.bold(totalTokensNeeded)}`));
      console.log(chalk.white(`• Available tokens: ${chalk.bold(tokenBalanceFormatted)}`));
      
      if (tokenBalanceFormatted < totalTokensNeeded) {
        throw new Error(
          `Insufficient token balance. Need ${totalTokensNeeded}, have ${tokenBalanceFormatted}`
        );
      }
      
      // Confirmation
      console.log(chalk.yellow('\n⚠️  Please verify the details above.'));
      console.log(chalk.yellow('The airdrop will start in 10 seconds. Press Ctrl+C to cancel.\n'));
      await this.delay(10000);
      
      // Process in batches
      const batchSize = config.airdrop.batchSize;
      const totalBatches = Math.ceil(recipients.length / batchSize);
      
      console.log(chalk.cyan(`\n🚀 Starting airdrop in ${totalBatches} batches of ${batchSize} addresses each\n`));
      
      for (let i = 0; i < totalBatches; i++) {
        const start = i * batchSize;
        const end = Math.min(start + batchSize, recipients.length);
        const batch = recipients.slice(start, end);
        
        await this.performBatchTransfer(batch, i + 1, totalBatches);
        
        // Delay between batches (except for last batch)
        if (i < totalBatches - 1) {
          console.log(chalk.gray(`⏳ Waiting ${config.airdrop.batchDelay}ms before next batch...`));
          await this.delay(config.airdrop.batchDelay);
        }
      }
      
      // Save results
      console.log(chalk.cyan('\n💾 Saving results...'));
      const summary = await this.saveResults();
      
      // Display final summary
      console.log(chalk.green.bold('\n✨ Airdrop Completed Successfully!\n'));
      console.log(chalk.cyan('📊 Final Summary:'));
      console.log(chalk.white(`• Total Recipients: ${chalk.bold(summary.totalRecipients)}`));
      console.log(chalk.white(`• Successful: ${chalk.green.bold(summary.successful)}`));
      console.log(chalk.white(`• Failed: ${chalk.red.bold(summary.failed)}`));
      console.log(chalk.white(`• Tokens Distributed: ${chalk.bold(summary.totalTokensDistributed)}`));
      console.log(chalk.white(`• Total Gas Used: ${chalk.bold(summary.totalGasUsed)}`));
      
    } catch (error) {
      console.error(chalk.red('\n❌ Airdrop Error:'), error.message);
      
      // Save any partial results
      if (this.successfulTransfers.length > 0 || this.failedTransfers.length > 0) {
        await this.saveResults();
      }
      
      process.exit(1);
    }
  }
}

// Run the airdrop
if (require.main === module) {
  const airdrop = new TokenAirdrop();
  airdrop.run();
}

module.exports = TokenAirdrop;
