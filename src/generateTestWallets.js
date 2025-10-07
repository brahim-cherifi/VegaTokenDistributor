const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const chalk = require('chalk');
const ora = require('ora');

// Generate exactly 1000 wallets for testing
const WALLET_COUNT = 1000;
const OUTPUT_DIR = './data';
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'test_wallets_1000.csv');

async function generateTestWallets() {
  console.log(chalk.cyan.bold('\n🚀 Generating 1,000 Test Wallets for Batch Airdrop\n'));
  
  // Create output directory if it doesn't exist
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }
  
  const spinner = ora(`Generating ${WALLET_COUNT} test wallets...`).start();
  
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
      if ((i + 1) % 100 === 0) {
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
    console.log(chalk.cyan('\n📊 Test Batch Summary:'));
    console.log(chalk.white(`• Total wallets: ${chalk.bold(WALLET_COUNT)}`));
    console.log(chalk.white(`• File location: ${chalk.bold(OUTPUT_FILE)}`));
    console.log(chalk.white(`• First wallet: ${chalk.bold(wallets[0].address)}`));
    console.log(chalk.white(`• Last wallet: ${chalk.bold(wallets[wallets.length - 1].address)}`));
    console.log(chalk.yellow('\n💡 This is perfect for testing 1 batch transaction!'));
    
  } catch (error) {
    spinner.fail(chalk.red('❌ Error generating wallets'));
    console.error(chalk.red('Error details:'), error.message);
    process.exit(1);
  }
}

// Run the generator
if (require.main === module) {
  generateTestWallets().catch(console.error);
}

module.exports = generateTestWallets;
