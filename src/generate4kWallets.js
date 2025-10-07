const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const chalk = require('chalk');
const ora = require('ora');

// Generate exactly 4000 wallets
const WALLET_COUNT = 4000;
const OUTPUT_DIR = './data';
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'wallets_4000_batch3.csv');

async function generate4kWallets() {
  console.log(chalk.cyan.bold('\n🚀 Generating 4,000 Wallets for Batch 3\n'));
  
  // Create output directory if it doesn't exist
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }
  
  const spinner = ora(`Generating ${WALLET_COUNT} wallets...`).start();
  
  const wallets = [];
  
  try {
    for (let i = 0; i < WALLET_COUNT; i++) {
      // Generate a new random wallet
      const wallet = ethers.Wallet.createRandom();
      
      wallets.push({
        index: i + 1,
        address: wallet.address
      });
      
      // Update spinner
      if ((i + 1) % 400 === 0) {
        spinner.text = `Generated ${i + 1}/${WALLET_COUNT} wallets...`;
      }
    }
    
    spinner.succeed(chalk.green(`✅ Generated ${WALLET_COUNT} wallets successfully!`));
    
    // Save to CSV
    const csvSpinner = ora('Saving wallets to CSV...').start();
    
    const csvWriter = createCsvWriter({
      path: OUTPUT_FILE,
      header: [
        { id: 'index', title: 'Index' },
        { id: 'address', title: 'Address' }
      ]
    });
    
    await csvWriter.writeRecords(wallets);
    csvSpinner.succeed(chalk.green(`✅ Wallets saved to ${OUTPUT_FILE}`));
    
    // Display summary
    console.log(chalk.cyan('\n📊 4K Batch Summary:'));
    console.log(chalk.white(`• Total wallets: ${chalk.bold(WALLET_COUNT)}`));
    console.log(chalk.white(`• File location: ${chalk.bold(OUTPUT_FILE)}`));
    console.log(chalk.white(`• First wallet: ${chalk.bold(wallets[0].address)}`));
    console.log(chalk.white(`• Last wallet: ${chalk.bold(wallets[wallets.length - 1].address)}`));
    console.log(chalk.yellow('\n💡 This will require 4 batch transactions of 1000 each!'));
    console.log(chalk.green('✨ Fresh 4,000 addresses ready for airdrop'));
    
  } catch (error) {
    spinner.fail(chalk.red('❌ Error generating wallets'));
    console.error(chalk.red('Error details:'), error.message);
    process.exit(1);
  }
}

// Run the generator
if (require.main === module) {
  generate4kWallets().catch(console.error);
}

module.exports = generate4kWallets;
