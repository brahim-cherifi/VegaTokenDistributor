require('dotenv').config();

// BSC Network Configuration
const config = {
  network: {
    chainId: 56, // BSC Mainnet
    name: 'BSC Mainnet',
    rpcUrl: process.env.BSC_RPC_URL || 'https://bsc-dataseed1.binance.org/',
    explorer: 'https://bscscan.com'
  },
  
  // Token Configuration
  token: {
    address: process.env.TOKEN_ADDRESS,
    decimals: 18 // Most BSC tokens use 18 decimals, adjust if different
  },
  
  // Airdrop Configuration
  airdrop: {
    tokensPerWallet: process.env.TOKENS_PER_WALLET || '1000',
    batchSize: parseInt(process.env.BATCH_SIZE) || 100,
    batchDelay: parseInt(process.env.BATCH_DELAY) || 5000
  },
  
  // Gas Configuration
  gas: {
    gasPrice: process.env.GAS_PRICE_GWEI || '5',
    gasLimit: process.env.GAS_LIMIT || '3000000'
  },
  
  // File Paths
  files: {
    walletList: './data/wallets.csv',
    distributionLog: './logs/distribution.log',
    errorLog: './logs/errors.log'
  }
};

// Standard BEP-20 Token ABI (minimal required functions)
const tokenABI = [
  // Read functions
  {
    "constant": true,
    "inputs": [],
    "name": "name",
    "outputs": [{"name": "", "type": "string"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [],
    "name": "symbol",
    "outputs": [{"name": "", "type": "string"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [],
    "name": "decimals",
    "outputs": [{"name": "", "type": "uint8"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [],
    "name": "totalSupply",
    "outputs": [{"name": "", "type": "uint256"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [{"name": "_owner", "type": "address"}],
    "name": "balanceOf",
    "outputs": [{"name": "balance", "type": "uint256"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [
      {"name": "_owner", "type": "address"},
      {"name": "_spender", "type": "address"}
    ],
    "name": "allowance",
    "outputs": [{"name": "", "type": "uint256"}],
    "type": "function"
  },
  // Write functions
  {
    "constant": false,
    "inputs": [
      {"name": "_to", "type": "address"},
      {"name": "_value", "type": "uint256"}
    ],
    "name": "transfer",
    "outputs": [{"name": "", "type": "bool"}],
    "type": "function"
  },
  {
    "constant": false,
    "inputs": [
      {"name": "_spender", "type": "address"},
      {"name": "_value", "type": "uint256"}
    ],
    "name": "approve",
    "outputs": [{"name": "", "type": "bool"}],
    "type": "function"
  },
  {
    "constant": false,
    "inputs": [
      {"name": "_from", "type": "address"},
      {"name": "_to", "type": "address"},
      {"name": "_value", "type": "uint256"}
    ],
    "name": "transferFrom",
    "outputs": [{"name": "", "type": "bool"}],
    "type": "function"
  },
  // Events
  {
    "anonymous": false,
    "inputs": [
      {"indexed": true, "name": "from", "type": "address"},
      {"indexed": true, "name": "to", "type": "address"},
      {"indexed": false, "name": "value", "type": "uint256"}
    ],
    "name": "Transfer",
    "type": "event"
  }
];

module.exports = {
  config,
  tokenABI
};
