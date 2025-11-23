module aletheia::comment_registry {
    use sui::table::{Self, Table};

    // ===== Errors =====
    const ECommentNotFound: u64 = 1;
    const EAlreadyRegistered: u64 = 2;

    // ===== Structs =====

    /// Global registry for comment access control
    /// Maps commentId -> (address -> paid status)
    /// Table<commentId, Table<address, bool>>
    public struct CommentRegistry has key {
        id: UID,
        // Outer table: commentId -> inner table
        // Inner table: address -> paid (bool)
        access_map: Table<ID, Table<address, bool>>,
    }

    // ===== Events =====

    public struct CommentRegistered has copy, drop {
        comment_id: ID,
        author: address,
    }

    public struct AccessGranted has copy, drop {
        comment_id: ID,
        user: address,
        paid: bool,
    }

    // ===== Initialization =====

    /// Initialize the global comment registry (called automatically on package deployment)
    fun init(ctx: &mut TxContext) {
        let registry = CommentRegistry {
            id: object::new(ctx),
            access_map: table::new(ctx),
        };
        transfer::share_object(registry);
    }

    // ===== Public Functions =====

    /// Create the global comment registry (for testing only)
    #[test_only]
    public fun create_registry(ctx: &mut TxContext): CommentRegistry {
        CommentRegistry {
            id: object::new(ctx),
            access_map: table::new(ctx),
        }
    }

    /// Register a comment in the registry (called after comment is created)
    /// Creates the entry: Table<commentId, Table<address, bool>>
    /// Author automatically gets access
    public fun register_comment(
        registry: &mut CommentRegistry,
        comment_id: ID,
        author: address,
        ctx: &mut TxContext,
    ) {
        // Check if already registered
        assert!(!table::contains(&registry.access_map, comment_id), EAlreadyRegistered);

        // Create inner table for this comment
        let mut comment_access = table::new(ctx);
        
        // Author automatically has access
        table::add(&mut comment_access, author, true);

        // Add to registry: Table<commentId, Table<address, bool>>
        table::add(&mut registry.access_map, comment_id, comment_access);

        sui::event::emit(CommentRegistered {
            comment_id,
            author,
        });
    }

    /// Grant access to a user (called when user purchases access)
    public fun grant_access(
        registry: &mut CommentRegistry,
        comment_id: ID,
        user: address,
        _ctx: &TxContext,
    ) {
        // Ensure comment is registered
        assert!(table::contains(&registry.access_map, comment_id), ECommentNotFound);

        let comment_access = table::borrow_mut(&mut registry.access_map, comment_id);
        
        if (table::contains(comment_access, user)) {
            // Update existing entry
            *table::borrow_mut(comment_access, user) = true;
        } else {
            // Add new entry
            table::add(comment_access, user, true);
        };

        sui::event::emit(AccessGranted {
            comment_id,
            user,
            paid: true,
        });
    }

    /// Check if a user has access to a comment
    public fun has_access(
        registry: &CommentRegistry,
        comment_id: ID,
        user: address,
    ): bool {
        if (!table::contains(&registry.access_map, comment_id)) {
            return false
        };

        let comment_access = table::borrow(&registry.access_map, comment_id);
        if (table::contains(comment_access, user)) {
            return *table::borrow(comment_access, user)
        };

        false
    }
}

