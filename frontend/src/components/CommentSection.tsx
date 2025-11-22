"use client";

import { useEffect, useState } from "react";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  MessageSquare,
  Send,
  Trash2,
  Reply,
  Loader2,
  Lock,
  Unlock,
  ThumbsUp,
} from "lucide-react";
import { uploadToWalrus } from "@/lib/walrus";
import { fetchFromWalrus } from "@/lib/walrus";
import {
  encryptComment,
  decryptComment,
  encryptKeyForPurchaser,
  EncryptedComment,
} from "@/lib/commentEncryption";
import { EncryptedData } from "@/lib/seal";
import { suiClient } from "@/lib/suiClient";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface Comment {
  _id: string;
  commentId: string; // Now an object ID (string) instead of number
  marketId: string;
  author: string;
  walrusCid: string;
  content?: string;
  timestamp: number;
  parentId?: string; // Now an object ID (string) instead of number
  isEncrypted?: boolean;
  unlockPrice?: number;
  purchasers?: string[];
  authorKeyBlobId?: string; // Walrus CID for author's SEAL-encrypted key
  purchaserKeyBlobId?: string; // Walrus CID for purchaser's SEAL-encrypted key
  upvotes?: number;
  upvoters?: string[];
}

interface CommentSectionProps {
  marketId: string;
}

export function CommentSection({ marketId }: CommentSectionProps) {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [loadingContent, setLoadingContent] = useState<Set<string>>(new Set());
  const [isEncrypted, setIsEncrypted] = useState(false);
  const [unlockPrice, setUnlockPrice] = useState("");
  const [purchasing, setPurchasing] = useState<Set<string>>(new Set());
  const [decrypting, setDecrypting] = useState<Set<string>>(new Set());
  const [upvoting, setUpvoting] = useState<Set<string>>(new Set());

  // Fetch comments from backend
  useEffect(() => {
    const fetchComments = async () => {
      try {
        setLoading(true);
        const response = await fetch(`${API_URL}/api/comments/${marketId}`);
        if (!response.ok) throw new Error("Failed to fetch comments");
        const data = await response.json();
        console.log("📝 Fetched comments:", data);
        // Debug: log encrypted comments
        const encryptedComments = data.filter((c: Comment) => c.isEncrypted);
        if (encryptedComments.length > 0) {
          console.log(
            "🔒 Encrypted comments found:",
            encryptedComments.map((c: Comment) => ({
              id: c.commentId,
              isEncrypted: c.isEncrypted,
              unlockPrice: c.unlockPrice,
              purchasers: c.purchasers,
            }))
          );
        }
        setComments(data);

        // Fetch content from Walrus for each comment (skip encrypted comments without access)
        data.forEach(async (comment: Comment) => {
          if (comment.walrusCid && !comment.content) {
            // Skip encrypted comments - they need to be decrypted separately
            if (comment.isEncrypted) {
              return;
            }

            setLoadingContent((prev) => new Set(prev).add(comment._id));
            try {
              const content = await fetchFromWalrus(comment.walrusCid);
              setComments((prevComments) =>
                prevComments.map((c) =>
                  c._id === comment._id ? { ...c, content } : c
                )
              );
            } catch (error) {
              console.error("Error fetching comment content:", error);
            } finally {
              setLoadingContent((prev) => {
                const newSet = new Set(prev);
                newSet.delete(comment._id);
                return newSet;
              });
            }
          }
        });
      } catch (error) {
        console.error("Error fetching comments:", error);
      } finally {
        setLoading(false);
      }
    };

    if (marketId) {
      fetchComments();
      // Poll for new comments every 10 seconds
      const interval = setInterval(fetchComments, 10000);
      return () => clearInterval(interval);
    }
  }, [marketId]);

  const handleSubmitComment = async () => {
    if (!account || !newComment.trim()) return;

    try {
      setSubmitting(true);

      let blobId: string;
      let authorKeyBlobId: string | undefined;

      if (isEncrypted && unlockPrice) {
        // Encrypt comment with SEAL
        const { encrypted, aesKey } = await encryptComment(
          newComment,
          account.address
        );

        // Encrypt AES key with SEAL for author
        const sealEncryptedKey = await encryptKeyForPurchaser(
          aesKey,
          account.address
        );

        // Upload encrypted content to Walrus
        const encryptedContent = JSON.stringify(encrypted);
        const { cid } = await uploadToWalrus(encryptedContent);
        blobId = cid;

        // Upload author's SEAL-encrypted key to Walrus
        const keyBlob = JSON.stringify(sealEncryptedKey);
        const { cid: keyCid } = await uploadToWalrus(keyBlob);
        authorKeyBlobId = keyCid;
      } else {
        // Regular unencrypted comment
        const { cid } = await uploadToWalrus(newComment);
        blobId = cid;
      }

      // Call Sui contract - comment is automatically shared
      const tx = new Transaction();

      if (isEncrypted && unlockPrice) {
        const priceMist = parseFloat(unlockPrice) * 1e9; // Convert SUI to mist
        tx.moveCall({
          target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::comments::post_encrypted_comment`,
          arguments: [
            tx.pure.id(marketId),
            tx.pure.string(blobId),
            replyingTo !== null
              ? tx.pure.option("address", replyingTo)
              : tx.pure.option("address", null),
            tx.pure.u64(priceMist),
          ],
        });

        // Note: Author key storage is handled via backend indexing
        // Backend listens for CommentPosted events and stores SEAL-encrypted keys
        // This allows purchasers to decrypt content after payment
      } else {
        tx.moveCall({
          target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::comments::post_comment`,
          arguments: [
            tx.pure.id(marketId),
            tx.pure.string(blobId),
            replyingTo !== null
              ? tx.pure.option("address", replyingTo)
              : tx.pure.option("address", null),
          ],
        });
      }

      await new Promise<void>((resolve, reject) => {
        signAndExecute(
          {
            transaction: tx,
            chain: 'sui:testnet', // or mainnet, depending on env. But usually just transaction is enough.
            // We need events to get the comment ID
          },
          {
            onSuccess: async (result) => {
              // Extract comment ID from events
              let commentId: string | undefined;
              
              // Check if we have events directly in result (SuiSignAndExecuteTransactionOutput)
              // The type might vary depending on the SDK version, but usually it returns the full response if options are set?
              // Actually useSignAndExecuteTransaction returns { digest, ... } by default.
              // We need to fetch the transaction details if they are not returned.
              // But let's try to see if we can get it.
              
              // Wait, the dApp kit signAndExecute might not return the full response with events unless we wait for it?
              // The `result` in onSuccess is `SuiSignAndExecuteTransactionOutput`.
              // It has `digest`.
              
              // We should fetch the transaction to get events.
              try {
                const txDetails = await suiClient.waitForTransaction({
                  digest: result.digest,
                  options: { showEvents: true },
                });

                if (txDetails.events) {
                  const postedEvent = txDetails.events.find((e) =>
                    e.type.includes("::comments::CommentPosted")
                  );
                  if (postedEvent && postedEvent.parsedJson) {
                    const json = postedEvent.parsedJson as any;
                    commentId = json.comment_id;
                  }
                }
              } catch (e) {
                console.error("Error fetching tx details:", e);
              }

              if (commentId && authorKeyBlobId && account) {
                try {
                  await fetch(`${API_URL}/api/comments/store-key`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      commentId,
                      keyType: "author",
                      keyBlobId: authorKeyBlobId,
                      userAddress: account.address,
                    }),
                  });
                  console.log("✅ Author key stored successfully");
                } catch (e) {
                  console.error("Error storing author key:", e);
                }
              }

              setNewComment("");
              setIsEncrypted(false);
              setUnlockPrice("");
              setReplyingTo(null);
              // Refresh comments after a short delay to allow indexing
              setTimeout(() => {
                fetch(`${API_URL}/api/comments/${marketId}`)
                  .then((res) => res.json())
                  .then((data) => setComments(data))
                  .catch(console.error);
              }, 2000);
              resolve();
            },
            onError: (error) => {
              console.error("Transaction failed:", error);
              alert("Failed to post comment. Please try again.");
              reject(error);
            },
          }
        );
      });
    } catch (error) {
      console.error("Error submitting comment:", error);
      alert("Failed to post comment. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePurchaseComment = async (comment: Comment) => {
    if (!account || !comment.isEncrypted || !comment.unlockPrice) return;

    try {
      setPurchasing((prev) => new Set(prev).add(comment.commentId));

      // Price is already in mist from backend
      const priceMist = BigInt(comment.unlockPrice);

      const tx = new Transaction();
      const [coin] = tx.splitCoins(tx.gas, [priceMist]);

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(20_000_000); // 0.02 SUI

      // Purchase access - takes Comment object directly
      tx.moveCall({
        target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::comments::purchase_comment_access`,
        arguments: [
          tx.object(comment.commentId), // Comment object ID
          coin,
        ],
      });

      await new Promise<void>((resolve, reject) => {
        signAndExecute(
          {
            transaction: tx,
          },
          {
            onSuccess: async () => {
              // After purchase, backend will encrypt the AES key with SEAL for this purchaser
              // Backend listens for CommentPurchased events and calls store_purchaser_key
              // This enables the purchaser to decrypt content using their Sui wallet
              setTimeout(() => {
                fetch(`${API_URL}/api/comments/${marketId}`)
                  .then((res) => res.json())
                  .then((data) => setComments(data))
                  .catch(console.error);
              }, 2000);
              resolve();
            },
            onError: (error) => {
              console.error("Purchase failed:", error);
              alert("Failed to purchase comment access.");
              reject(error);
            },
          }
        );
      });
    } catch (error) {
      console.error("Error purchasing comment:", error);
      alert("Failed to purchase comment access.");
    } finally {
      setPurchasing((prev) => {
        const newSet = new Set(prev);
        newSet.delete(comment.commentId);
        return newSet;
      });
    }
  };

  const handleDecryptComment = async (comment: Comment) => {
    if (!account || !comment.isEncrypted) return;

    try {
      setDecrypting((prev) => new Set(prev).add(comment.commentId));

      // Check if user has access
      const hasAccess =
        comment.author === account.address ||
        (comment.purchasers && comment.purchasers.includes(account.address));

      if (!hasAccess) {
        // Don't show alert - the purchase button should be visible in the UI
        // Just return early
        return;
      }

      // Fetch encrypted content from Walrus
      const encryptedContentStr = await fetchFromWalrus(comment.walrusCid);
      const encrypted: EncryptedComment = JSON.parse(encryptedContentStr);

      // Fetch SEAL-encrypted key
      // For author: use authorKeyBlobId
      // For purchaser: need to fetch their encrypted key from the comment's purchaser_keys table
      let sealEncryptedKey: EncryptedData;

      if (comment.author === account.address) {
        // Author: fetch their key from authorKeyBlobId
        if (!comment.authorKeyBlobId) {
          throw new Error(
            "Author key not found. The comment author needs to store their key."
          );
        }
        const keyBlob = await fetchFromWalrus(comment.authorKeyBlobId);
        sealEncryptedKey = JSON.parse(keyBlob);
      } else {
        // Purchaser: fetch their key from purchaserKeyBlobId
        if (!comment.purchaserKeyBlobId) {
          throw new Error(
            "Your decryption key is not yet available. Please contact the comment author or wait for key distribution."
          );
        }
        const keyBlob = await fetchFromWalrus(comment.purchaserKeyBlobId);
        sealEncryptedKey = JSON.parse(keyBlob);
      }

      // Decrypt comment
      const decryptedContent = await decryptComment(
        encrypted,
        sealEncryptedKey,
        suiClient
      );

      // Update comment with decrypted content
      setComments((prevComments) =>
        prevComments.map((c) =>
          c._id === comment._id ? { ...c, content: decryptedContent } : c
        )
      );
    } catch (error) {
      console.error("Error decrypting comment:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      alert(`Failed to decrypt comment: ${errorMessage}`);
    } finally {
      setDecrypting((prev) => {
        const newSet = new Set(prev);
        newSet.delete(comment.commentId);
        return newSet;
      });
    }
  };

  const handleUpvoteComment = async (comment: Comment) => {
    if (!account) return;

    // Check if user has already upvoted
    if (comment.upvoters && comment.upvoters.includes(account.address)) {
      return; // Already upvoted, can't upvote again
    }

    try {
      setUpvoting((prev) => new Set(prev).add(comment.commentId));

      const tx = new Transaction();
      // Upvote takes Comment object by mutable reference
      tx.moveCall({
        target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::comments::upvote_comment`,
        arguments: [
          tx.object(comment.commentId), // Comment object ID
        ],
      });

      await new Promise<void>((resolve, reject) => {
        signAndExecute(
          {
            transaction: tx,
          },
          {
            onSuccess: () => {
              // Optimistically update the UI
              setComments((prevComments) =>
                prevComments.map((c) =>
                  c.commentId === comment.commentId
                    ? {
                        ...c,
                        upvotes: (c.upvotes || 0) + 1,
                        upvoters: [...(c.upvoters || []), account.address],
                      }
                    : c
                )
              );
              // Refresh comments after a short delay to get accurate data from backend
              setTimeout(() => {
                fetch(`${API_URL}/api/comments/${marketId}`)
                  .then((res) => res.json())
                  .then((data) => setComments(data))
                  .catch(console.error);
              }, 2000);
              resolve();
            },
            onError: (error) => {
              console.error("Upvote failed:", error);
              alert("Failed to upvote comment.");
              reject(error);
            },
          }
        );
      });
    } catch (error) {
      console.error("Error upvoting comment:", error);
      alert("Failed to upvote comment.");
    } finally {
      setUpvoting((prev) => {
        const newSet = new Set(prev);
        newSet.delete(comment.commentId);
        return newSet;
      });
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!account || !confirm("Are you sure you want to delete this comment?"))
      return;

    try {
      const tx = new Transaction();
      // Delete takes Comment object directly (by value, not reference)
      tx.moveCall({
        target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::comments::delete_comment`,
        arguments: [
          tx.object(commentId), // Comment object ID
        ],
      });

      await new Promise<void>((resolve, reject) => {
        signAndExecute(
          {
            transaction: tx,
          },
          {
            onSuccess: () => {
              setTimeout(() => {
                fetch(`${API_URL}/api/comments/${marketId}`)
                  .then((res) => res.json())
                  .then((data) => setComments(data))
                  .catch(console.error);
              }, 2000);
              resolve();
            },
            onError: reject,
          }
        );
      });
    } catch (error) {
      console.error("Error deleting comment:", error);
      alert("Failed to delete comment.");
    }
  };

  const formatAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return "just now";
  };

  const topLevelComments = comments.filter((c) => !c.parentId);
  const getReplies = (parentId: string) =>
    comments.filter((c) => c.parentId === parentId);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Comment Input */}
      {account ? (
        <div className="space-y-3">
          {replyingTo !== null && (
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Reply className="w-4 h-4" />
              Replying to comment #{replyingTo}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setReplyingTo(null)}
                className="text-xs"
              >
                Cancel
              </Button>
            </div>
          )}
          <Textarea
            placeholder="Share your thoughts..."
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 min-h-[100px]"
          />
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="encrypt"
                checked={isEncrypted}
                onCheckedChange={(checked) =>
                  setIsEncrypted(checked as boolean)
                }
              />
              <label
                htmlFor="encrypt"
                className="text-sm text-slate-300 cursor-pointer flex items-center gap-1"
              >
                <Lock className="w-3 h-3" />
                Encrypt (Premium)
              </label>
            </div>
            {isEncrypted && (
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  placeholder="Price (SUI)"
                  value={unlockPrice}
                  onChange={(e) => setUnlockPrice(e.target.value)}
                  className="w-24 bg-slate-800/50 border-slate-700 text-white"
                  step="0.001"
                  min="0"
                />
                <span className="text-xs text-slate-400">SUI</span>
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <Button
              onClick={handleSubmitComment}
              disabled={
                !newComment.trim() ||
                submitting ||
                (isEncrypted && !unlockPrice)
              }
              className="bg-gray-700 hover:bg-gray-600"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Posting...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  Post Comment
                </>
              )}
            </Button>
          </div>
        </div>
      ) : (
        <Card className="bg-slate-800/30 border-slate-700 p-4">
          <p className="text-slate-400 text-center">
            Connect your wallet to join the discussion
          </p>
        </Card>
      )}

      {/* Comments List */}
      <div className="space-y-4">
        {topLevelComments.length === 0 ? (
          <div className="text-center py-8 text-slate-400">
            <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>No comments yet. Be the first to share your thoughts!</p>
          </div>
        ) : (
          topLevelComments.map((comment) => (
            <div key={comment._id} className="space-y-3">
              <Card className="bg-slate-800/30 border-slate-700 p-4 hover:bg-slate-800/50 transition-colors">
                <div className="flex gap-3">
                  <Avatar className="w-10 h-10 bg-gray-700">
                    <AvatarFallback className="bg-transparent text-gray-200 font-bold">
                      {comment.author.slice(2, 4).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-200">
                          {formatAddress(comment.author)}
                        </span>
                        <span className="text-xs text-slate-500">
                          {formatTime(comment.timestamp)}
                        </span>
                      </div>
                      <div className="flex gap-2 items-center">
                        {account && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleUpvoteComment(comment)}
                              disabled={
                                upvoting.has(comment.commentId) ||
                                (comment.upvoters &&
                                  comment.upvoters.includes(account.address))
                              }
                              className={`text-xs ${
                                comment.upvoters &&
                                comment.upvoters.includes(account.address)
                                  ? "text-blue-400 hover:text-blue-300"
                                  : "text-slate-400 hover:text-gray-300"
                              }`}
                            >
                              {upvoting.has(comment.commentId) ? (
                                <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                              ) : (
                                <ThumbsUp
                                  className={`w-3 h-3 mr-1 ${
                                    comment.upvoters &&
                                    comment.upvoters.includes(account.address)
                                      ? "fill-current"
                                      : ""
                                  }`}
                                />
                              )}
                              {comment.upvotes || 0}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setReplyingTo(comment.commentId)}
                              className="text-xs text-slate-400 hover:text-gray-300"
                            >
                              <Reply className="w-3 h-3 mr-1" />
                              Reply
                            </Button>
                          </>
                        )}
                        {account?.address === comment.author && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              handleDeleteComment(comment.commentId)
                            }
                            className="text-xs text-slate-400 hover:text-gray-300"
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="text-slate-300">
                      {(comment.isEncrypted || comment.unlockPrice) && (
                        <div className="mb-2 flex items-center gap-2 text-xs text-slate-400">
                          <Lock className="w-3 h-3" />
                          <span>Encrypted Comment</span>
                          {comment.unlockPrice && (
                            <span>
                              • {(comment.unlockPrice / 1e9).toFixed(3)} SUI to
                              unlock
                            </span>
                          )}
                        </div>
                      )}
                      {loadingContent.has(comment._id) ? (
                        <div className="flex items-center gap-2 text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading content...
                        </div>
                      ) : comment.isEncrypted || comment.unlockPrice ? (
                        // Encrypted comment - show purchase/decrypt UI
                        <div className="space-y-2">
                          {comment.content ? (
                            // Show decrypted content if available
                            <p className="whitespace-pre-wrap">
                              {comment.content}
                            </p>
                          ) : (
                            // Show purchase/decrypt UI if not decrypted
                            <>
                              <p className="text-slate-500 italic mb-2">
                                🔒 This is an encrypted premium comment
                              </p>
                              {account ? (
                                <div className="flex gap-2 flex-wrap">
                                  {/* Check if user has access */}
                                  {(() => {
                                    const isAuthor =
                                      comment.author === account.address;
                                    const hasPurchased =
                                      comment.purchasers &&
                                      comment.purchasers.includes(
                                        account.address
                                      );
                                    const hasAccess = isAuthor || hasPurchased;

                                    if (hasAccess) {
                                      // User has access - show decrypt button
                                      return (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() =>
                                            handleDecryptComment(comment)
                                          }
                                          disabled={decrypting.has(
                                            comment.commentId
                                          )}
                                          className="text-xs"
                                        >
                                          {decrypting.has(comment.commentId) ? (
                                            <>
                                              <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                              Decrypting...
                                            </>
                                          ) : (
                                            <>
                                              <Unlock className="w-3 h-3 mr-1" />
                                              Decrypt
                                            </>
                                          )}
                                        </Button>
                                      );
                                    } else {
                                      // User doesn't have access - show purchase button
                                      return (
                                        <Button
                                          size="sm"
                                          onClick={() =>
                                            handlePurchaseComment(comment)
                                          }
                                          disabled={
                                            purchasing.has(comment.commentId) ||
                                            !comment.unlockPrice
                                          }
                                          className="text-xs bg-blue-600 hover:bg-blue-700 text-white"
                                        >
                                          {purchasing.has(comment.commentId) ? (
                                            <>
                                              <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                              Purchasing...
                                            </>
                                          ) : (
                                            <>
                                              <Lock className="w-3 h-3 mr-1" />
                                              Purchase{" "}
                                              {comment.unlockPrice
                                                ? `(${(
                                                    comment.unlockPrice / 1e9
                                                  ).toFixed(3)} SUI)`
                                                : ""}
                                            </>
                                          )}
                                        </Button>
                                      );
                                    }
                                  })()}
                                </div>
                              ) : (
                                <div className="text-sm text-slate-400">
                                  <p className="mb-2">
                                    Connect your wallet to purchase and view
                                    this encrypted comment
                                  </p>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      alert(
                                        "Please connect your wallet to purchase this comment"
                                      );
                                    }}
                                    className="text-xs"
                                  >
                                    <Lock className="w-3 h-3 mr-1" />
                                    Connect Wallet to Purchase
                                  </Button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap">
                          {comment.content || "Content unavailable"}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </Card>

              {/* Replies */}
              {getReplies(comment.commentId).map((reply) => (
                <div key={reply._id} className="ml-12">
                  <Card className="bg-slate-800/20 border-slate-700/50 p-4 hover:bg-slate-800/40 transition-colors">
                    <div className="flex gap-3">
                      <Avatar className="w-8 h-8 bg-gray-700">
                        <AvatarFallback className="bg-transparent text-gray-200 font-bold text-xs">
                          {reply.author.slice(2, 4).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-200 text-sm">
                              {formatAddress(reply.author)}
                            </span>
                            <span className="text-xs text-slate-500">
                              {formatTime(reply.timestamp)}
                            </span>
                          </div>
                          <div className="flex gap-2 items-center">
                            {account && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleUpvoteComment(reply)}
                                disabled={
                                  upvoting.has(reply.commentId) ||
                                  (reply.upvoters &&
                                    reply.upvoters.includes(account.address))
                                }
                                className={`text-xs ${
                                  reply.upvoters &&
                                  reply.upvoters.includes(account.address)
                                    ? "text-blue-400 hover:text-blue-300"
                                    : "text-slate-400 hover:text-gray-300"
                                }`}
                              >
                                {upvoting.has(reply.commentId) ? (
                                  <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                ) : (
                                  <ThumbsUp
                                    className={`w-3 h-3 mr-1 ${
                                      reply.upvoters &&
                                      reply.upvoters.includes(account.address)
                                        ? "fill-current"
                                        : ""
                                    }`}
                                  />
                                )}
                                {reply.upvotes || 0}
                              </Button>
                            )}
                            {account?.address === reply.author && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  handleDeleteComment(reply.commentId)
                                }
                                className="text-xs text-slate-400 hover:text-gray-300"
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="text-slate-300 text-sm">
                          {loadingContent.has(reply._id) ? (
                            <div className="flex items-center gap-2 text-slate-500">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Loading...
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap">
                              {reply.content || "Content unavailable"}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
