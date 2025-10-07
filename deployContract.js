const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');
require('dotenv').config();

// BatchAirdrop contract bytecode (compiled from Solidity)
const CONTRACT_BYTECODE = JSON.parse(
  fs.readFileSync('./contracts/out/BatchAirdrop.sol/BatchAirdrop.json', 'utf8')
).bytecode.object;

const CONTRACT_ABI = JSON.parse(
  fs.readFileSync('./contracts/out/BatchAirdrop.sol/BatchAirdrop.json', 'utf8')
).abi;

async function deployBatchAirdrop() {
  console.log(chalk.cyan.bold('\n🚀 Deploying BatchAirdrop Contract to BSC Mainnet\n'));
  
  try {
    // Connect to BSC
    const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org/');
    
    // Check private key
    if (!process.env.PRIVATE_KEY || process.env.PRIVATE_KEY === 'YOUR_PRIVATE_KEY_HERE') {
      throw new Error('Please set your private key in the .env file');
    }
    
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    console.log(chalk.white('🔑 Deployer Address:', chalk.yellow(wallet.address)));
    
    // Check BNB balance
    const balance = await provider.getBalance(wallet.address);
    console.log(chalk.white('💰 BNB Balance:', chalk.yellow(ethers.formatEther(balance), 'BNB')));
    
    if (balance < ethers.parseEther('0.001')) {
      throw new Error('Insufficient BNB for deployment. Need at least 0.001 BNB');
    }
    
    // Get current gas price
    const feeData = await provider.getFeeData();
    const gasPrice = feeData.gasPrice;
    console.log(chalk.white('⛽ Current Gas Price:', chalk.yellow(ethers.formatUnits(gasPrice, 'gwei'), 'Gwei')));
    
    // Estimate deployment cost
    const estimatedGas = 1000000n; // Approximate for contract deployment
    const estimatedCost = estimatedGas * gasPrice;
    console.log(chalk.white('📊 Estimated Deployment Cost:', chalk.yellow(ethers.formatEther(estimatedCost), 'BNB')));
    
    console.log(chalk.yellow('\n⚠️  Deploying contract in 5 seconds... Press Ctrl+C to cancel\n'));
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    const spinner = ora('Deploying BatchAirdrop contract...').start();
    
    // Deploy the contract
    const contractFactory = new ethers.ContractFactory(CONTRACT_ABI, CONTRACT_BYTECODE, wallet);
    
    const contract = await contractFactory.deploy({
      gasPrice: ethers.parseUnits('0.1', 'gwei') // Use low gas price
    });
    
    spinner.text = 'Waiting for deployment confirmation...';
    
    // Wait for deployment
    await contract.waitForDeployment();
    const contractAddress = await contract.getAddress();
    
    spinner.succeed(chalk.green('✅ Contract deployed successfully!'));
    
    // Display results
    console.log(chalk.green.bold('\n🎉 BatchAirdrop Contract Deployed!\n'));
    console.log(chalk.white('📄 Contract Address:', chalk.yellow.bold(contractAddress)));
    console.log(chalk.white('🔗 View on BSCScan:', chalk.blue(`https://bscscan.com/address/${contractAddress}`)));
    console.log(chalk.white('👤 Owner:', chalk.yellow(wallet.address)));
    
    // Save contract address to .env
    const envPath = path.join(__dirname, '.env');
    const envContent = fs.readFileSync(envPath, 'utf8');
    
    if (!envContent.includes('BATCH_CONTRACT_ADDRESS')) {
      fs.appendFileSync(envPath, `\n# Deployed BatchAirdrop Contract\nBATCH_CONTRACT_ADDRESS=${contractAddress}\n`);
      console.log(chalk.green('\n✅ Contract address saved to .env file'));
    } else {
      console.log(chalk.yellow('\n⚠️  Update BATCH_CONTRACT_ADDRESS in .env file to:'));
      console.log(chalk.yellow.bold(contractAddress));
    }
    
    // Create deployment record
    const deploymentInfo = {
      contractAddress,
      deployerAddress: wallet.address,
      network: 'BSC Mainnet',
      deployedAt: new Date().toISOString(),
      gasPrice: ethers.formatUnits(gasPrice, 'gwei') + ' Gwei'
    };
    
    const deploymentFile = './contracts/deployment.json';
    fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));
    console.log(chalk.white('\n📝 Deployment info saved to:', chalk.gray(deploymentFile)));
    
    console.log(chalk.cyan.bold('\n🎯 Next Steps:'));
    console.log(chalk.white('1. The contract is now deployed and ready to use!'));
    console.log(chalk.white('2. Run the test batch airdrop:'));
    console.log(chalk.yellow.bold('   npm run test-batch-airdrop'));
    
    return contractAddress;
    
  } catch (error) {
    console.error(chalk.red('\n❌ Deployment Error:'), error.message);
    process.exit(1);
  }
}

// Run deployment
if (require.main === module) {
  deployBatchAirdrop();
}

module.exports = deployBatchAirdrop;
