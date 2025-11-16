/// Market Comments Module
/// Enables users to post comments on markets with content stored on Walrus
/// Supports encrypted premium comments with payment-gated access
/// Uses individual Comment objects for better scalability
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
const EInsufficientPayment: u64 = 3;
const EAlreadyPurchased: u64 = 4;
const ENotEncrypted: u64 = 5;

/// Comment on a market - each comment is its own object
public struct Comment has key, store {
    id: UID,
    author: address,
    market_id: ID,
    walrus_cid: String, // Comment content stored on Walrus
    timestamp: u64,
    parent_id: Option<ID>, // Parent comment ID for threaded replies
    upvotes: u64,
    upvoters: VecSet<address>, // Track who upvoted
    // Premium content fields
    is_encrypted: bool,
    unlock_price: u64, // Price in SUI mist to decrypt
    purchasers: VecSet<address>, // Who has purchased access
    earnings: Balance<SUI>, // Earnings from content sales
    author_key_cid: Option<String>, // SEAL-encrypted key CID for author (stored on Walrus)
    // Purchaser keys: address -> SEAL-encrypted key CID
    purchaser_keys: Table<address, String>,
}

// Events
public struct CommentPosted has copy, drop {
    comment_id: ID,
    market_id: ID,
    author: address,
    walrus_cid: String,
    timestamp: u64,
    parent_id: Option<ID>,
    is_encrypted: bool,
    unlock_price: u64,
}

public struct CommentDeleted has copy, drop {
    comment_id: ID,
    market_id: ID,
    author: address,
}

public struct CommentUpvoted has copy, drop {
    comment_id: ID,
    market_id: ID,
    voter: address,
    new_total: u64,
}

public struct CommentPurchased has copy, drop {
    comment_id: ID,
    market_id: ID,
    purchaser: address,
    price_paid: u64,
    author: address,
}

public struct PurchaserKeyStored has copy, drop {
    comment_id: ID,
    purchaser: address,
    key_cid: String,
}

/// Post a regular (unencrypted) comment
/// Creates and shares the Comment object so others can interact with it
public fun post_comment(
    market_id: ID,
    walrus_cid: String,
    parent_id: Option<ID>,
    ctx: &mut TxContext,
) {
    let comment = post_comment_internal(market_id, walrus_cid, parent_id, false, 0, ctx);
    transfer::share_object(comment);
}

/// Post a premium encrypted comment (requires payment to access)
/// Creates and shares the Comment object so others can interact with it
public fun post_encrypted_comment(
    market_id: ID,
    walrus_cid: String, // Encrypted content CID
    parent_id: Option<ID>,
    unlock_price: u64,
    ctx: &mut TxContext,
) {
    let comment = post_comment_internal(market_id, walrus_cid, parent_id, true, unlock_price, ctx);
    transfer::share_object(comment);
}

/// Internal function to post a comment
fun post_comment_internal(
    market_id: ID,
    walrus_cid: String,
    parent_id: Option<ID>,
    is_encrypted: bool,
    unlock_price: u64,
    ctx: &mut TxContext,
): Comment {
    let comment = Comment {
        id: object::new(ctx),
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
        author_key_cid: option::none(),
        purchaser_keys: table::new(ctx),
    };

    // Emit event for indexing
    event::emit(CommentPosted {
        comment_id: object::id(&comment),
        market_id,
        author: ctx.sender(),
        walrus_cid,
        timestamp: ctx.epoch_timestamp_ms(),
        parent_id,
        is_encrypted,
        unlock_price,
    });

    comment
}

/// Upvote a comment
public fun upvote_comment(
    comment: &mut Comment,
    ctx: &mut TxContext,
) {
    // Add upvote if not already upvoted
    if (!vec_set::contains(&comment.upvoters, &ctx.sender())) {
        vec_set::insert(&mut comment.upvoters, ctx.sender());
        comment.upvotes = comment.upvotes + 1;

        event::emit(CommentUpvoted {
            comment_id: object::id(comment),
            market_id: comment.market_id,
            voter: ctx.sender(),
            new_total: comment.upvotes,
        });
    };
}

/// Purchase access to encrypted comment content
public fun purchase_comment_access(
    comment: &mut Comment,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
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
        comment_id: object::id(comment),
        market_id: comment.market_id,
        purchaser: ctx.sender(),
        price_paid: paid_amount,
        author: comment.author,
    });
}

/// Store SEAL-encrypted key for a purchaser (called after purchase)
/// Can be called by author or purchaser
public fun store_purchaser_key(
    comment: &mut Comment,
    purchaser: address,
    key_cid: String,
    ctx: &TxContext,
) {
    // Only author or the purchaser themselves can store keys
    assert!(
        comment.author == ctx.sender() || purchaser == ctx.sender(),
        EUnauthorized
    );
    // Purchaser must have purchased access
    assert!(vec_set::contains(&comment.purchasers, &purchaser), EAlreadyPurchased);

    // Store the key
    if (table::contains(&comment.purchaser_keys, purchaser)) {
        *table::borrow_mut(&mut comment.purchaser_keys, purchaser) = key_cid;
    } else {
        table::add(&mut comment.purchaser_keys, purchaser, key_cid);
    };

    event::emit(PurchaserKeyStored {
        comment_id: object::id(comment),
        purchaser,
        key_cid,
    });
}

/// Store author's SEAL-encrypted key
public fun store_author_key(
    comment: &mut Comment,
    key_cid: String,
    ctx: &mut TxContext,
) {
    assert!(comment.author == ctx.sender(), EUnauthorized);
    comment.author_key_cid = option::some(key_cid);
}

/// Withdraw earnings from encrypted comments (author only)
#[allow(lint(self_transfer))]
public fun withdraw_earnings(
    comment: &mut Comment,
    ctx: &mut TxContext,
) {
    assert!(comment.author == ctx.sender(), EUnauthorized);

    let amount = balance::value(&comment.earnings);
    if (amount > 0) {
        let withdrawn = coin::take(&mut comment.earnings, amount, ctx);
        transfer::public_transfer(withdrawn, ctx.sender());
    };
}

/// Delete a comment (only author can delete)
/// Transfers any remaining earnings to author and destroys the comment
#[allow(lint(self_transfer))]
public fun delete_comment(
    comment: Comment,
    ctx: &mut TxContext,
) {
    // Get comment_id before destructuring (since id will be moved)
    let comment_id = object::id(&comment);
    let author = comment.author;
    let market_id = comment.market_id;

    assert!(author == ctx.sender(), EUnauthorized);

    let Comment {
        id,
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
        earnings,
        author_key_cid: _,
        purchaser_keys,
    } = comment;

    // Return any remaining earnings to author
    let earnings_amount = balance::value(&earnings);
    if (earnings_amount > 0) {
        let withdrawn = coin::from_balance(earnings, ctx);
        transfer::public_transfer(withdrawn, author);
    } else {
        balance::destroy_zero(earnings);
    };

    // Destroy the purchaser_keys table (keys will be cleaned up automatically)
    // Note: We can't iterate over table keys in Sui Move, so we just destroy the table
    // The keys will be cleaned up when the object is deleted
    table::destroy_empty(purchaser_keys);

    // Destroy the comment object
    object::delete(id);

    event::emit(CommentDeleted {
        comment_id,
        market_id,
        author,
    });
}

/// Check if user has access to encrypted comment
public fun has_access(
    comment: &Comment,
    user: address,
): bool {
    // Author always has access, or if not encrypted, or if purchased
    comment.author == user ||
    !comment.is_encrypted ||
    vec_set::contains(&comment.purchasers, &user)
}

/// Get purchaser's SEAL-encrypted key CID
public fun get_purchaser_key(
    comment: &Comment,
    purchaser: address,
): Option<String> {
    if (table::contains(&comment.purchaser_keys, purchaser)) {
        option::some(*table::borrow(&comment.purchaser_keys, purchaser))
    } else {
        option::none()
    }
}

// Accessors
public fun comment_id(comment: &Comment): ID { object::id(comment) }
public fun author(comment: &Comment): address { comment.author }
public fun market_id(comment: &Comment): ID { comment.market_id }
public fun walrus_cid(comment: &Comment): String { comment.walrus_cid }
public fun timestamp(comment: &Comment): u64 { comment.timestamp }
public fun parent_id(comment: &Comment): Option<ID> { comment.parent_id }
public fun upvotes(comment: &Comment): u64 { comment.upvotes }
public fun is_encrypted(comment: &Comment): bool { comment.is_encrypted }
public fun unlock_price(comment: &Comment): u64 { comment.unlock_price }
public fun earnings_amount(comment: &Comment): u64 { balance::value(&comment.earnings) }
public fun author_key_cid(comment: &Comment): Option<String> { comment.author_key_cid }
