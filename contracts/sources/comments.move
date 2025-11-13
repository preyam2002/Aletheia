/// Market Comments Module
/// Enables users to post comments on markets with content stored on Walrus
/// Supports encrypted premium comments with payment-gated access
module aletheia::comments;

use std::string::String;
use sui::event;
use sui::table::{Self, Table};
use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::sui::SUI;
use sui::vec_set::{Self, VecSet};

// Error codes
const EUnauthorized: u64 = 1;
const ECommentNotFound: u64 = 2;
const EInsufficientPayment: u64 = 3;
const EAlreadyPurchased: u64 = 4;
const ENotEncrypted: u64 = 5;

/// Comment on a market
public struct Comment has store {
    id: u64,
    author: address,
    market_id: ID,
    walrus_cid: String, // Comment content stored on Walrus
    timestamp: u64,
    parent_id: Option<u64>, // For threaded replies
    upvotes: u64,
    upvoters: VecSet<address>, // Track who upvoted
    // Premium content fields
    is_encrypted: bool,
    unlock_price: u64, // Price in SUI mist to decrypt
    purchasers: VecSet<address>, // Who has purchased access
    earnings: Balance<SUI>, // Earnings from content sales
}

/// Global comment registry (shared object)
public struct CommentRegistry has key {
    id: UID,
    // Market ID -> Vec of comments
    comments_by_market: Table<ID, vector<Comment>>,
    // Global comment counter
    next_comment_id: u64,
    // Comment ID -> index mapping for faster lookups
    comment_indices: Table<u64, CommentIndex>,
}

/// Helper struct to locate comments
public struct CommentIndex has store, copy, drop {
    market_id: ID,
    index: u64,
}

// Events
public struct CommentPosted has copy, drop {
    comment_id: u64,
    market_id: ID,
    author: address,
    walrus_cid: String,
    timestamp: u64,
    parent_id: Option<u64>,
    is_encrypted: bool,
    unlock_price: u64,
}

public struct CommentDeleted has copy, drop {
    comment_id: u64,
    market_id: ID,
    author: address,
}

public struct CommentUpvoted has copy, drop {
    comment_id: u64,
    market_id: ID,
    voter: address,
    new_total: u64,
}

public struct CommentPurchased has copy, drop {
    comment_id: u64,
    market_id: ID,
    purchaser: address,
    price_paid: u64,
    author: address,
}

/// Initialize the comment registry (called once during deployment)
fun init(ctx: &mut TxContext) {
    let registry = CommentRegistry {
        id: object::new(ctx),
        comments_by_market: table::new(ctx),
        next_comment_id: 1,
        comment_indices: table::new(ctx),
    };
    transfer::share_object(registry);
}

/// Post a regular (unencrypted) comment
public fun post_comment(
    registry: &mut CommentRegistry,
    market_id: ID,
    walrus_cid: String,
    parent_id: Option<u64>,
    ctx: &mut TxContext,
) {
    post_comment_internal(registry, market_id, walrus_cid, parent_id, false, 0, ctx);
}

/// Post a premium encrypted comment (requires payment to access)
public fun post_encrypted_comment(
    registry: &mut CommentRegistry,
    market_id: ID,
    walrus_cid: String, // Encrypted content CID
    parent_id: Option<u64>,
    unlock_price: u64,
    ctx: &mut TxContext,
) {
    post_comment_internal(registry, market_id, walrus_cid, parent_id, true, unlock_price, ctx);
}

/// Internal function to post a comment
fun post_comment_internal(
    registry: &mut CommentRegistry,
    market_id: ID,
    walrus_cid: String,
    parent_id: Option<u64>,
    is_encrypted: bool,
    unlock_price: u64,
    ctx: &TxContext,
) {
    let comment_id = registry.next_comment_id;
    registry.next_comment_id = comment_id + 1;

    let comment = Comment {
        id: comment_id,
        author: ctx.sender(),
        market_id,
        walrus_cid,
        timestamp: ctx.epoch_timestamp_ms(),
        parent_id,
        upvotes: 0,
        upvoters: vec_set::empty(),
        is_encrypted,
        unlock_price,
        purchasers: vec_set::empty(),
        earnings: balance::zero(),
    };

    // Get or create comments vector for this market
    if (!table::contains(&registry.comments_by_market, market_id)) {
        table::add(&mut registry.comments_by_market, market_id, vector::empty<Comment>());
    };

    let comments = table::borrow_mut(&mut registry.comments_by_market, market_id);
    let index = vector::length(comments);
    vector::push_back(comments, comment);

    // Store index mapping
    table::add(&mut registry.comment_indices, comment_id, CommentIndex { market_id, index });

    // Emit event for indexing
    event::emit(CommentPosted {
        comment_id,
        market_id,
        author: ctx.sender(),
        walrus_cid,
        timestamp: ctx.epoch_timestamp_ms(),
        parent_id,
        is_encrypted,
        unlock_price,
    });
}

/// Upvote a comment
public fun upvote_comment(
    registry: &mut CommentRegistry,
    comment_id: u64,
    ctx: &mut TxContext,
) {
    assert!(table::contains(&registry.comment_indices, comment_id), ECommentNotFound);

    let index_info = table::borrow(&registry.comment_indices, comment_id);
    let comments = table::borrow_mut(&mut registry.comments_by_market, index_info.market_id);
    let comment = vector::borrow_mut(comments, index_info.index);

    // Add upvote if not already upvoted
    if (!vec_set::contains(&comment.upvoters, &ctx.sender())) {
        vec_set::insert(&mut comment.upvoters, ctx.sender());
        comment.upvotes = comment.upvotes + 1;

        event::emit(CommentUpvoted {
            comment_id,
            market_id: comment.market_id,
            voter: ctx.sender(),
            new_total: comment.upvotes,
        });
    };
}

/// Purchase access to encrypted comment content
public fun purchase_comment_access(
    registry: &mut CommentRegistry,
    comment_id: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(table::contains(&registry.comment_indices, comment_id), ECommentNotFound);

    let index_info = table::borrow(&registry.comment_indices, comment_id);
    let comments = table::borrow_mut(&mut registry.comments_by_market, index_info.market_id);
    let comment = vector::borrow_mut(comments, index_info.index);

    assert!(comment.is_encrypted, ENotEncrypted);
    assert!(!vec_set::contains(&comment.purchasers, &ctx.sender()), EAlreadyPurchased);

    let paid_amount = coin::value(&payment);
    assert!(paid_amount >= comment.unlock_price, EInsufficientPayment);

    // Add payment to comment earnings
    let payment_balance = coin::into_balance(payment);
    balance::join(&mut comment.earnings, payment_balance);

    // Grant access
    vec_set::insert(&mut comment.purchasers, ctx.sender());

    event::emit(CommentPurchased {
        comment_id,
        market_id: comment.market_id,
        purchaser: ctx.sender(),
        price_paid: paid_amount,
        author: comment.author,
    });
}

/// Withdraw earnings from encrypted comments (author only)
#[allow(lint(self_transfer))]
public fun withdraw_earnings(
    registry: &mut CommentRegistry,
    comment_id: u64,
    ctx: &mut TxContext,
) {
    assert!(table::contains(&registry.comment_indices, comment_id), ECommentNotFound);

    let index_info = table::borrow(&registry.comment_indices, comment_id);
    let comments = table::borrow_mut(&mut registry.comments_by_market, index_info.market_id);
    let comment = vector::borrow_mut(comments, index_info.index);

    assert!(comment.author == ctx.sender(), EUnauthorized);

    let amount = balance::value(&comment.earnings);
    if (amount > 0) {
        let withdrawn = coin::take(&mut comment.earnings, amount, ctx);
        transfer::public_transfer(withdrawn, ctx.sender());
    };
}

/// Delete a comment (only author can delete)
#[allow(lint(self_transfer))]
public fun delete_comment(
    registry: &mut CommentRegistry,
    comment_id: u64,
    ctx: &mut TxContext,
) {
    assert!(table::contains(&registry.comment_indices, comment_id), ECommentNotFound);

    let index_info = table::borrow(&registry.comment_indices, comment_id);
    let market_id = index_info.market_id;
    let comments = table::borrow_mut(&mut registry.comments_by_market, market_id);
    let comment = vector::borrow(comments, index_info.index);

    assert!(comment.author == ctx.sender(), EUnauthorized);

    // Return any remaining earnings to author before deleting
    let removed_comment = vector::remove(comments, index_info.index);
    let earnings_amount = balance::value(&removed_comment.earnings);
    if (earnings_amount > 0) {
        let Comment {
            id: _,
            author: _,
            market_id: _,
            walrus_cid: _,
            timestamp: _,
            parent_id: _,
            upvotes: _,
            upvoters: _,
            is_encrypted: _,
            unlock_price: _,
            purchasers: _,
            earnings
        } = removed_comment;
        let withdrawn = coin::from_balance(earnings, ctx);
        transfer::public_transfer(withdrawn, ctx.sender());
    } else {
        let Comment {
            id: _,
            author: _,
            market_id: _,
            walrus_cid: _,
            timestamp: _,
            parent_id: _,
            upvotes: _,
            upvoters: _,
            is_encrypted: _,
            unlock_price: _,
            purchasers: _,
            earnings
        } = removed_comment;
        balance::destroy_zero(earnings);
    };

    // Update indices for remaining comments
    let len = vector::length(comments);
    let mut i = index_info.index;
    while (i < len) {
        let c = vector::borrow(comments, i);
        let old_index = table::borrow_mut(&mut registry.comment_indices, c.id);
        old_index.index = i;
        i = i + 1;
    };

    event::emit(CommentDeleted {
        comment_id,
        market_id,
        author: ctx.sender(),
    });
}

/// Check if user has access to encrypted comment
public fun has_access(
    registry: &CommentRegistry,
    comment_id: u64,
    user: address,
): bool {
    if (!table::contains(&registry.comment_indices, comment_id)) {
        return false
    };

    let index_info = table::borrow(&registry.comment_indices, comment_id);
    let comments = table::borrow(&registry.comments_by_market, index_info.market_id);
    let comment = vector::borrow(comments, index_info.index);

    // Author always has access, or if not encrypted, or if purchased
    comment.author == user ||
    !comment.is_encrypted ||
    vec_set::contains(&comment.purchasers, &user)
}

// Accessors
public fun comment_id(comment: &Comment): u64 { comment.id }
public fun author(comment: &Comment): address { comment.author }
public fun market_id(comment: &Comment): ID { comment.market_id }
public fun walrus_cid(comment: &Comment): String { comment.walrus_cid }
public fun timestamp(comment: &Comment): u64 { comment.timestamp }
public fun parent_id(comment: &Comment): Option<u64> { comment.parent_id }
public fun upvotes(comment: &Comment): u64 { comment.upvotes }
public fun is_encrypted(comment: &Comment): bool { comment.is_encrypted }
public fun unlock_price(comment: &Comment): u64 { comment.unlock_price }
public fun earnings_amount(comment: &Comment): u64 { balance::value(&comment.earnings) }
