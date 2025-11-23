module aletheia::encrypted_comments {
    use std::string::String;
    use sui::sui::SUI;
    use sui::coin::Coin;
    use sui::vec_set::{Self, VecSet};
    use sui::balance::{Self, Balance};
    use aletheia::comment_registry::{Self, CommentRegistry};

    // ===== Errors =====
    const EInvalidFee: u64 = 1;
    const ENoAccess: u64 = 2;
    const ENotAuthor: u64 = 3;
    const EInvalidId: u64 = 4;
    const EAlreadyPurchased: u64 = 5;

    // ===== Structs =====

    /// Encrypted comment - shared object
    public struct EncryptedComment has key {
        id: UID,
        market_id: ID,
        author: address,
        unencrypted_walrus_cid: String,  // Always-visible unencrypted content on Walrus
        preview_walrus_cid: String,      // Unencrypted preview content on Walrus (deprecated, kept for compatibility)
        walrus_cid: String,              // Encrypted content on Walrus
        unlock_price: u64,               // Price in SUI mist (0 = free)
        purchasers: VecSet<address>,     // Who has paid for access
        earnings: Balance<SUI>,          // Accumulated earnings
        created_at: u64,
        upvotes: u64,                    // Total upvotes
        upvoters: VecSet<address>,       // Who has upvoted
    }

    // ===== Events =====

    public struct CommentPosted has copy, drop {
        comment_id: ID,
        market_id: ID,
        author: address,
        unencrypted_walrus_cid: String,   // Always-visible unencrypted content CID
        preview_walrus_cid: String,   // Unencrypted preview content CID (deprecated)
        walrus_cid: String,
        unlock_price: u64,
        created_at: u64,
    }

    public struct AccessPurchased has copy, drop {
        comment_id: ID,
        purchaser: address,
        price: u64,
    }

    public struct EarningsWithdrawn has copy, drop {
        comment_id: ID,
        author: address,
        amount: u64,
    }

    public struct CommentUpvoted has copy, drop {
        comment_id: ID,
        market_id: ID,
        voter: address,
        new_total: u64,
    }

    public struct CommentDeleted has copy, drop {
        comment_id: ID,
        market_id: ID,
        author: address,
    }

    // ===== Public Functions =====

    /// Post an encrypted comment (free or paid)
    /// Comment is created first, then registered in the registry
    entry fun post_encrypted_comment(
        registry: &mut CommentRegistry,
        market_id: ID,
        unencrypted_walrus_cid: String,
        preview_walrus_cid: String,
        walrus_cid: String,
        unlock_price: u64,
        created_at: u64,
        ctx: &mut TxContext,
    ) {
        let comment_uid = object::new(ctx);
        let comment_id = object::uid_to_inner(&comment_uid);
        let author = ctx.sender();

        // Author automatically has access
        let mut purchasers = vec_set::empty();
        purchasers.insert(author);

        let comment = EncryptedComment {
            id: comment_uid,
            market_id,
            author,
            unencrypted_walrus_cid,
            preview_walrus_cid,
            walrus_cid,
            unlock_price,
            purchasers,
            earnings: balance::zero(),
            created_at,
            upvotes: 0,
            upvoters: vec_set::empty(),
        };

        // Register comment in registry (creates Table<commentId, Table<address, bool>> entry)
        comment_registry::register_comment(registry, comment_id, author, ctx);

        sui::event::emit(CommentPosted {
            comment_id,
            market_id,
            author,
            unencrypted_walrus_cid,
            preview_walrus_cid,
            walrus_cid,
            unlock_price,
            created_at,
        });

        transfer::share_object(comment);
    }

    /// Update the Walrus CID for a comment (author only)
    /// This allows updating the encrypted data after comment creation
    entry fun update_walrus_cid(
        comment: &mut EncryptedComment,
        new_walrus_cid: String,
        ctx: &TxContext,
    ) {
        let author = ctx.sender();
        assert!(comment.author == author, ENotAuthor);
        
        comment.walrus_cid = new_walrus_cid;
    }

    /// Purchase access to encrypted comment (one-time fee)
    entry fun purchase_access(
        registry: &mut CommentRegistry,
        comment: &mut EncryptedComment,
        payment: Coin<SUI>,
        ctx: &mut TxContext,
    ) {
        let purchaser = ctx.sender();
        let comment_id = object::id(comment);

        // Check payment amount
        assert!(payment.value() == comment.unlock_price, EInvalidFee);

        // Check not already purchased
        assert!(!comment.purchasers.contains(&purchaser), EAlreadyPurchased);

        // Add to purchasers list
        comment.purchasers.insert(purchaser);

        // Grant access in registry: Table<commentId, Table<address, bool>>
        comment_registry::grant_access(registry, comment_id, purchaser, ctx);

        // Add payment to earnings
        let payment_balance = payment.into_balance();
        comment.earnings.join(payment_balance);

        sui::event::emit(AccessPurchased {
            comment_id,
            purchaser,
            price: comment.unlock_price,
        });
    }

    /// Free comment - anyone can access
    entry fun free_access(
        registry: &mut CommentRegistry,
        comment: &mut EncryptedComment,
        ctx: &mut TxContext,
    ) {
        let user = ctx.sender();
        let comment_id = object::id(comment);

        // Must be free comment
        assert!(comment.unlock_price == 0, EInvalidFee);

        // Add to purchasers (even though free)
        if (!comment.purchasers.contains(&user)) {
            comment.purchasers.insert(user);
        };

        // Grant access in registry (free access)
        comment_registry::grant_access(registry, comment_id, user, ctx);
    }

    /// Withdraw earnings (author only)
    entry fun withdraw_earnings(
        comment: &mut EncryptedComment,
        ctx: &mut TxContext,
    ) {
        let author = ctx.sender();
        assert!(comment.author == author, ENotAuthor);

        let amount = comment.earnings.value();
        if (amount > 0) {
            let withdrawn = comment.earnings.split(amount);
            let coin = withdrawn.into_coin(ctx);
            transfer::public_transfer(coin, author);

            sui::event::emit(EarningsWithdrawn {
                comment_id: object::id(comment),
                author,
                amount,
            });
        };
    }

    /// Upvote a comment
    entry fun upvote_comment(
        comment: &mut EncryptedComment,
        ctx: &mut TxContext,
    ) {
        let voter = ctx.sender();

        // Add upvote if not already upvoted
        if (!comment.upvoters.contains(&voter)) {
            comment.upvoters.insert(voter);
            comment.upvotes = comment.upvotes + 1;

            sui::event::emit(CommentUpvoted {
                comment_id: object::id(comment),
                market_id: comment.market_id,
                voter,
                new_total: comment.upvotes,
            });
        };
    }

    /// Delete comment (author only)
    #[allow(lint(self_transfer))]
    public fun delete_comment(
        comment: EncryptedComment,
        ctx: &mut TxContext,
    ) {
        let comment_id = object::id(&comment);
        let market_id = comment.market_id;
        let author = comment.author;

        assert!(author == ctx.sender(), ENotAuthor);

        let EncryptedComment {
            id,
            market_id: _,
            author: _,
            unencrypted_walrus_cid: _,
            preview_walrus_cid: _,
            walrus_cid: _,
            unlock_price: _,
            purchasers: _,
            earnings,
            created_at: _,
            upvotes: _,
            upvoters: _,
        } = comment;

        // Return any remaining earnings to author
        let amount = earnings.value();
        if (amount > 0) {
            let coin = earnings.into_coin(ctx);
            transfer::public_transfer(coin, author);
        } else {
            earnings.destroy_zero();
        };

        object::delete(id);

        sui::event::emit(CommentDeleted {
            comment_id,
            market_id,
            author,
        });
    }

    // ===== SEAL Access Control =====

    /// Called by SEAL key servers to verify user has access
    /// ID format: [package_id][registry_id]
    /// Uses the registry ID (which exists before encryption, like Lumora pattern)
    entry fun seal_approve(
        id: vector<u8>,
        registry: &CommentRegistry,
        comment_id: ID,
        ctx: &TxContext,
    ) {
        let user = ctx.sender();

        // Verify ID format: [32 bytes package ID][32 bytes registry ID]
        assert!(id.length() == 64, EInvalidId);

        // Verify user has access via registry: Table<commentId, Table<address, bool>>
        assert!(
            comment_registry::has_access(registry, comment_id, user),
            ENoAccess
        );
    }

    // ===== View Functions =====

    public fun has_access(
        registry: &CommentRegistry,
        comment_id: ID,
        user: address,
    ): bool {
        comment_registry::has_access(registry, comment_id, user)
    }

    /// Get unencrypted CID for a comment
    public fun unencrypted_cid(comment: &EncryptedComment): String {
        comment.unencrypted_walrus_cid
    }

    /// Get preview CID for a comment (deprecated, kept for compatibility)
    public fun preview_cid(comment: &EncryptedComment): String {
        comment.preview_walrus_cid
    }

    /// Get number of purchasers for a comment
    public fun purchaser_count(comment: &EncryptedComment): u64 {
        comment.purchasers.size()
    }

    public fun has_direct_access(comment: &EncryptedComment, user: address): bool {
        comment.purchasers.contains(&user) || comment.author == user
    }

    public fun walrus_cid(comment: &EncryptedComment): String {
        comment.walrus_cid
    }

    public fun unlock_price(comment: &EncryptedComment): u64 {
        comment.unlock_price
    }

    public fun author(comment: &EncryptedComment): address {
        comment.author
    }

    public fun earnings(comment: &EncryptedComment): u64 {
        comment.earnings.value()
    }

    // ===== Test Helpers =====

    #[test_only]
    public fun destroy_for_testing(comment: EncryptedComment) {
        let EncryptedComment {
            id,
            earnings,
            purchasers: _,
            market_id: _,
            author: _,
            unencrypted_walrus_cid: _,
            preview_walrus_cid: _,
            walrus_cid: _,
            unlock_price: _,
            created_at: _,
            upvotes: _,
            upvoters: _,
        } = comment;
        earnings.destroy_for_testing();
        object::delete(id);
    }

    #[test]
    fun test_purchase_and_access() {
        use sui::coin;
        use sui::test_scenario;

        let author = @0xA;
        let user = @0xB;
        let mut scenario = test_scenario::begin(author);

        // Create registry first
        let mut registry = comment_registry::create_registry(scenario.ctx());
        transfer::share_object(registry);

        // Author posts encrypted comment
        {
            let ctx = scenario.ctx();
            let mut registry = scenario.take_shared<CommentRegistry>();
            post_encrypted_comment(
                &mut registry,
                object::id_from_address(@0x1), // market_id
                std::string::utf8(b"unencrypted123"), // unencrypted_walrus_cid
                std::string::utf8(b"preview123"), // preview_walrus_cid
                std::string::utf8(b"walrus123"),  // walrus_cid
                1000, // unlock_price: 1000 MIST
                0,    // created_at
                ctx,
            );
            test_scenario::return_shared(registry);
        };

        // User purchases access
        scenario.next_tx(user);
        {
            let mut registry = scenario.take_shared<CommentRegistry>();
            let mut comment = scenario.take_shared<EncryptedComment>();
            let payment = coin::mint_for_testing<SUI>(1000, scenario.ctx());

            purchase_access(&mut registry, &mut comment, payment, scenario.ctx());

            assert!(has_direct_access(&comment, user));
            assert!(earnings(&comment) == 1000);

            test_scenario::return_shared(registry);
            test_scenario::return_shared(comment);
        };

        // Verify SEAL access control
        scenario.next_tx(user);
        {
            let registry = scenario.take_shared<CommentRegistry>();
            let comment = scenario.take_shared<EncryptedComment>();
            let comment_id = object::id(&comment);

            // Construct SEAL ID: [package_id][comment_id]
            let mut seal_id = @aletheia.to_bytes();
            seal_id.append(comment_id.to_bytes());

            seal_approve(seal_id, &registry, comment_id, scenario.ctx());

            test_scenario::return_shared(registry);
            test_scenario::return_shared(comment);
        };

        scenario.end();
    }
}
