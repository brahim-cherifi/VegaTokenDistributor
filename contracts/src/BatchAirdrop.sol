// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
    function allowance(address owner, address spender) external view returns (uint256);
}

/**
 * @title BatchAirdrop
 * @dev Optimized contract for batch token transfers to multiple recipients
 * @notice Can handle 500-1000 addresses per transaction efficiently
 */
contract BatchAirdrop {
    // Events
    event BatchTransferCompleted(
        address indexed token,
        uint256 recipientCount,
        uint256 totalAmount
    );
    
    event BatchTransferWithAmounts(
        address indexed token,
        uint256 recipientCount,
        uint256 totalAmount
    );

    // Errors
    error ArrayLengthMismatch();
    error InsufficientBalance();
    error InsufficientAllowance();
    error InvalidAddress();
    error TransferFailed();
    error ZeroAmount();
    
    // State variables
    address public owner;
    mapping(address => bool) public authorized;
    
    modifier onlyAuthorized() {
        require(authorized[msg.sender] || msg.sender == owner, "Not authorized");
        _;
    }
    
    constructor() {
        owner = msg.sender;
        authorized[msg.sender] = true;
    }
    
    /**
     * @dev Transfer the same amount of tokens to multiple recipients
     * @param token The token contract address
     * @param recipients Array of recipient addresses
     * @param amount Amount to send to each recipient
     */
    function batchTransferSameAmount(
        address token,
        address[] calldata recipients,
        uint256 amount
    ) external onlyAuthorized {
        if (amount == 0) revert ZeroAmount();
        
        uint256 totalAmount = amount * recipients.length;
        IERC20 tokenContract = IERC20(token);
        
        // Check balance and allowance
        uint256 balance = tokenContract.balanceOf(msg.sender);
        if (balance < totalAmount) revert InsufficientBalance();
        
        uint256 allowance = tokenContract.allowance(msg.sender, address(this));
        if (allowance < totalAmount) revert InsufficientAllowance();
        
        // Perform transfers
        unchecked {
            for (uint256 i = 0; i < recipients.length; i++) {
                if (recipients[i] == address(0)) revert InvalidAddress();
                
                bool success = tokenContract.transferFrom(
                    msg.sender,
                    recipients[i],
                    amount
                );
                
                if (!success) revert TransferFailed();
            }
        }
        
        emit BatchTransferCompleted(token, recipients.length, totalAmount);
    }
    
    /**
     * @dev Transfer different amounts of tokens to multiple recipients
     * @param token The token contract address
     * @param recipients Array of recipient addresses
     * @param amounts Array of amounts for each recipient
     */
    function batchTransferWithAmounts(
        address token,
        address[] calldata recipients,
        uint256[] calldata amounts
    ) external onlyAuthorized {
        if (recipients.length != amounts.length) revert ArrayLengthMismatch();
        
        IERC20 tokenContract = IERC20(token);
        uint256 totalAmount = 0;
        
        // Calculate total amount
        unchecked {
            for (uint256 i = 0; i < amounts.length; i++) {
                totalAmount += amounts[i];
            }
        }
        
        // Check balance and allowance
        uint256 balance = tokenContract.balanceOf(msg.sender);
        if (balance < totalAmount) revert InsufficientBalance();
        
        uint256 allowance = tokenContract.allowance(msg.sender, address(this));
        if (allowance < totalAmount) revert InsufficientAllowance();
        
        // Perform transfers
        unchecked {
            for (uint256 i = 0; i < recipients.length; i++) {
                if (recipients[i] == address(0)) revert InvalidAddress();
                if (amounts[i] == 0) continue; // Skip zero amounts
                
                bool success = tokenContract.transferFrom(
                    msg.sender,
                    recipients[i],
                    amounts[i]
                );
                
                if (!success) revert TransferFailed();
            }
        }
        
        emit BatchTransferWithAmounts(token, recipients.length, totalAmount);
    }
    
    /**
     * @dev Direct transfer from contract (if tokens are sent to contract)
     * @param token The token contract address
     * @param recipients Array of recipient addresses
     * @param amount Amount to send to each recipient
     */
    function directBatchTransfer(
        address token,
        address[] calldata recipients,
        uint256 amount
    ) external onlyAuthorized {
        if (amount == 0) revert ZeroAmount();
        
        IERC20 tokenContract = IERC20(token);
        uint256 totalAmount = amount * recipients.length;
        
        // Check contract balance
        uint256 balance = tokenContract.balanceOf(address(this));
        if (balance < totalAmount) revert InsufficientBalance();
        
        // Perform transfers
        unchecked {
            for (uint256 i = 0; i < recipients.length; i++) {
                if (recipients[i] == address(0)) revert InvalidAddress();
                
                bool success = tokenContract.transfer(recipients[i], amount);
                if (!success) revert TransferFailed();
            }
        }
        
        emit BatchTransferCompleted(token, recipients.length, totalAmount);
    }
    
    /**
     * @dev Authorize an address to use batch functions
     * @param user Address to authorize
     * @param status Authorization status
     */
    function setAuthorized(address user, bool status) external {
        require(msg.sender == owner, "Only owner");
        authorized[user] = status;
    }
    
    /**
     * @dev Transfer ownership
     * @param newOwner New owner address
     */
    function transferOwnership(address newOwner) external {
        require(msg.sender == owner, "Only owner");
        require(newOwner != address(0), "Invalid address");
        owner = newOwner;
        authorized[newOwner] = true;
    }
    
    /**
     * @dev Emergency function to recover stuck tokens
     * @param token Token address to recover
     * @param to Address to send tokens to
     * @param amount Amount to recover
     */
    function recoverTokens(
        address token,
        address to,
        uint256 amount
    ) external {
        require(msg.sender == owner, "Only owner");
        IERC20(token).transfer(to, amount);
    }
    
    /**
     * @dev Check how many recipients can be processed in one transaction
     * @return maxRecipients Estimated maximum recipients per transaction
     */
    function estimateMaxRecipients() external pure returns (uint256) {
        // BSC block gas limit is 140M
        // Each transfer costs roughly 65k-85k gas
        // Safe estimate: 1000 recipients per transaction
        return 1000;
    }
}
