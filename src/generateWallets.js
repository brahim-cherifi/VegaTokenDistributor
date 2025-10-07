const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const chalk = require('chalk');
const ora = require('ora');

// Number of wallets to generate
const WALLET_COUNT = 20000;
const OUTPUT_DIR = './data';
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'wallets.csv');

async function generateWallets() {
  console.log(chalk.cyan.bold('\n🚀 Vega Token Airdrop - Wallet Generator\n'));
  
  // Create output directory if it doesn't exist
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }
  
  // Check if wallet file already exists
  if (fs.existsSync(OUTPUT_FILE)) {
    console.log(chalk.yellow('⚠️  Wallet file already exists!'));
    const readline = require('readline').createInterface({
      input: process.stdin,
      output: process.stdout
    });
    
    const answer = await new Promise(resolve => {
      readline.question('Do you want to overwrite it? (yes/no): ', resolve);
    });
    readline.close();
    
    if (answer.toLowerCase() !== 'yes' && answer.toLowerCase() !== 'y') {
      console.log(chalk.red('❌ Operation cancelled'));
      process.exit(0);
    }
  }
  
  const spinner = ora(`Generating ${WALLET_COUNT} wallets...`).start();
  
  const wallets = [];
  const batchSize = 1000;
  
  try {
    for (let i = 0; i < WALLET_COUNT; i++) {
      // Generate a new random wallet
      const wallet = ethers.Wallet.createRandom();
      
      wallets.push({
        index: i + 1,
        address: wallet.address,
        privateKey: wallet.privateKey // Optional: Remove for production
      });
      
      // Update spinner
      if ((i + 1) % batchSize === 0) {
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
        { id: 'address', title: 'Address' },
        // { id: 'privateKey', title: 'PrivateKey' } // Optional: Include for testing
      ]
    });
    
    await csvWriter.writeRecords(wallets);
    csvSpinner.succeed(chalk.green(`✅ Wallets saved to ${OUTPUT_FILE}`));
    
    // Display summary
    console.log(chalk.cyan('\n📊 Summary:'));
    console.log(chalk.white(`• Total wallets generated: ${chalk.bold(WALLET_COUNT)}`));
    console.log(chalk.white(`• Output file: ${chalk.bold(OUTPUT_FILE)}`));
    console.log(chalk.white(`• First wallet: ${chalk.bold(wallets[0].address)}`));
    console.log(chalk.white(`• Last wallet: ${chalk.bold(wallets[wallets.length - 1].address)}`));
    
    // Create a sample file with just 10 wallets for testing
    const sampleFile = path.join(OUTPUT_DIR, 'sample_wallets.csv');
    const sampleWriter = createCsvWriter({
      path: sampleFile,
      header: [
        { id: 'index', title: 'Index' },
        { id: 'address', title: 'Address' }
      ]
    });
    
    await sampleWriter.writeRecords(wallets.slice(0, 10));
    console.log(chalk.yellow(`\n💡 Sample file with 10 wallets created at: ${sampleFile}`));
    
  } catch (error) {
    spinner.fail(chalk.red('❌ Error generating wallets'));
    console.error(chalk.red('Error details:'), error.message);
    process.exit(1);
  }
}

// Alternative function to load wallets from existing CSV
async function loadWalletsFromCSV(filePath) {
  const csv = require('csv-parser');
  const wallets = [];
  
  return new Promise((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row) => {
        if (row.address || row.Address) {
          wallets.push({
            address: row.address || row.Address,
            index: wallets.length + 1
          });
        }
      })
      .on('end', () => {
        console.log(chalk.green(`✅ Loaded ${wallets.length} wallets from ${filePath}`));
        resolve(wallets);
      })
      .on('error', (error) => {
        reject(error);
      });
  });
}

// Run the generator if called directly
if (require.main === module) {
  generateWallets().catch(console.error);
}

module.exports = {
  generateWallets,
  loadWalletsFromCSV
};
