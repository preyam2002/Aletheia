"use client";

import { useEffect, useState } from "react";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSignPersonalMessage,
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
  Users,
} from "lucide-react";
import { EmptyListState } from "./EmptyState";
import { uploadToWalrus } from "@/lib/walrus";
import { fetchFromWalrus } from "@/lib/walrus";
import {
  postEncryptedComment,
  purchaseCommentAccess,
  decryptComment,
  checkAccess,
} from "@/lib/encryptedComments";
import { suiClient } from "@/lib/suiClient";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface Comment {
  _id: string;
  commentId: string; // Object ID from blockchain
  marketId: string;
  author: string;
  walrusCid: string;
  unencrypted_walrus_cid?: string;
  preview_walrus_cid?: string; // For backward compatibility
  content?: string;
  unencryptedContent?: string;
  timestamp: number;
  parentId?: string;
  isEncrypted?: boolean;
  unlockPrice?: number;
  purchasers?: string[];
  upvotes?: number;
  upvoters?: string[];
  // Note: SEAL handles key management automatically, no key blob IDs needed
}

interface CommentSectionProps {
  marketId: string;
}

export function CommentSection({ marketId }: CommentSectionProps) {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { mutateAsync: signPersonalMessage } = useSignPersonalMessage();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState("");
  const [newUnencryptedComment, setNewUnencryptedComment] = useState("");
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

        // Fetch content from Walrus for each comment
        data.forEach(async (comment: Comment) => {
          const WALRUS_AGGREGATOR =
            process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR_URL ||
            process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR ||
            "https://aggregator.walrus-testnet.walrus.space";

          // Fetch unencrypted content if available
          // For backward compatibility, also check preview_walrus_cid if unencrypted_walrus_cid is missing
          const unencryptedCid =
            comment.unencrypted_walrus_cid || comment.preview_walrus_cid;
          if (unencryptedCid && !comment.unencryptedContent) {
            setLoadingContent((prev) => new Set(prev).add(comment._id));
            try {
              const response = await fetch(
                `${WALRUS_AGGREGATOR}/v1/blobs/${unencryptedCid}`
              );
              if (response.ok) {
                const arrayBuffer = await response.arrayBuffer();
                const unencryptedContent = new TextDecoder().decode(
                  new Uint8Array(arrayBuffer)
                );
                setComments((prevComments) =>
                  prevComments.map((c) =>
                    c._id === comment._id ? { ...c, unencryptedContent } : c
                  )
                );
              }
            } catch (error) {
              console.error("Error fetching unencrypted content:", error);
            } finally {
              setLoadingContent((prev) => {
                const newSet = new Set(prev);
                newSet.delete(comment._id);
                return newSet;
              });
            }
          }

          // Fetch encrypted/decrypted content for non-encrypted comments
          if (comment.walrusCid && !comment.content && !comment.isEncrypted) {
            setLoadingContent((prev) => new Set(prev).add(comment._id));
            try {
              const response = await fetch(
                `${WALRUS_AGGREGATOR}/v1/blobs/${comment.walrusCid}`
              );
              if (!response.ok) throw new Error("Failed to fetch from Walrus");
              const arrayBuffer = await response.arrayBuffer();
              const content = new TextDecoder().decode(
                new Uint8Array(arrayBuffer)
              );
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
    if (!account || (!newUnencryptedComment.trim() && !newComment.trim()))
      return;

    try {
      setSubmitting(true);

      // Calculate unlock price in MIST
      // If not a premium comment (isEncrypted = false), price is 0 (free)
      const priceMist =
        isEncrypted && unlockPrice
          ? Math.floor(parseFloat(unlockPrice) * 1e9)
          : 0;

      // Use unencrypted content (or newComment if unencrypted is empty for backward compatibility)
      const unencryptedContent =
        newUnencryptedComment.trim() || newComment.trim();
      const premiumContent =
        isEncrypted && unlockPrice && newComment.trim()
          ? newComment.trim()
          : undefined;

      // Post comment with unencrypted content and optional premium content
      const { digest, commentId } = await postEncryptedComment(
        unencryptedContent, // unencryptedContent (always visible)
        marketId,
        priceMist,
        suiClient,
        (tx: Transaction) =>
          new Promise((resolve, reject) => {
            signAndExecute(
              { transaction: tx as any },
              {
                onSuccess: (result) => resolve(result),
                onError: (error) => {
                  console.error("Transaction failed:", error);
                  alert("Failed to post comment. Please try again.");
                  reject(error);
                },
              }
            );
          }),
        account.address, // Pass user address
        premiumContent // premiumContent (encrypted if paid)
      );

      console.log("✅ Comment posted successfully. Transaction:", digest);

      // Reset form
      setNewComment("");
      setNewUnencryptedComment("");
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

      // Purchase access using new SEAL-based system
      await purchaseCommentAccess(
        comment.commentId,
        comment.unlockPrice,
        (tx: Transaction) =>
          new Promise((resolve, reject) => {
            signAndExecute(
              { transaction: tx as any },
              {
                onSuccess: (result) => {
                  console.log("✅ Access purchased successfully");
                  // Refresh comments to update purchasers list
                  setTimeout(() => {
                    fetch(`${API_URL}/api/comments/${marketId}`)
                      .then((res) => res.json())
                      .then((data) => setComments(data))
                      .catch(console.error);
                  }, 2000);
                  resolve(result);
                },
                onError: (error) => {
                  console.error("Purchase failed:", error);
                  alert("Failed to purchase comment access.");
                  reject(error);
                },
              }
            );
          })
      );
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

      // Check if user has access (optional check - SEAL will verify on-chain)
      const hasAccess =
        comment.author === account.address ||
        (comment.purchasers && comment.purchasers.includes(account.address));

      if (!hasAccess) {
        console.log(
          "No access to comment - purchase or claim free access first"
        );
        return;
      }

      // Decrypt comment (or fetch plaintext if free)
      // SEAL key servers will verify on-chain access via seal_approve() for paid comments
      // We need to sign a personal message for SEAL authentication
      // Using useSignPersonalMessage hook (same approach as Lumora messaging)
      const signPersonalMessageFn = async (
        message: Uint8Array
      ): Promise<string> => {
        // Use the dapp-kit hook to sign the message (Lumora pattern from sessionKeyStorage.ts)
        const result = await signPersonalMessage({
          message: message,
        });

        if (!result || !result.signature) {
          throw new Error(
            "Failed to sign personal message. User may have cancelled."
          );
        }

        // Return the signature as a string (SessionKey expects string format)
        return result.signature;
      };

      const decryptedContent = await decryptComment(
        comment.commentId,
        comment.walrusCid,
        account.address,
        suiClient,
        comment.unlockPrice || 0,
        signPersonalMessageFn
      );

      // Update comment with decrypted content
      setComments((prevComments) =>
        prevComments.map((c) =>
          c._id === comment._id ? { ...c, content: decryptedContent } : c
        )
      );

      console.log("✅ Comment decrypted successfully");
    } catch (error) {
      console.error("Error decrypting comment:", error);
      console.error("Error type:", typeof error);
      console.error("Error details:", error);

      // Extract error message with better handling
      let errorMessage = "Unknown error";
      if (error instanceof Error) {
        errorMessage = error.message || error.toString() || "Unknown error";
      } else if (typeof error === "string") {
        errorMessage = error;
      } else if (error && typeof error === "object") {
        errorMessage =
          (error as any).message ||
          (error as any).error ||
          (error as any).reason ||
          JSON.stringify(error) ||
          "Unknown error";
      } else if (error !== null && error !== undefined) {
        errorMessage = String(error);
      }

      // Remove duplicate "Failed to decrypt comment:" prefix if present
      if (errorMessage.startsWith("Failed to decrypt comment:")) {
        errorMessage = errorMessage
          .replace("Failed to decrypt comment:", "")
          .trim();
      }

      alert(
        `Failed to decrypt comment: ${errorMessage || "Unknown error occurred"}`
      );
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
      // Upvote takes EncryptedComment object by mutable reference
      tx.moveCall({
        target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::encrypted_comments::upvote_comment`,
        arguments: [
          tx.object(comment.commentId), // Comment object ID
        ],
      });

      await new Promise<void>((resolve, reject) => {
        signAndExecute(
          {
            transaction: tx as any,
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
      // Delete takes EncryptedComment object directly (by value, not reference)
      tx.moveCall({
        target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::encrypted_comments::delete_comment`,
        arguments: [
          tx.object(commentId), // Comment object ID
        ],
      });

      await new Promise<void>((resolve, reject) => {
        signAndExecute(
          {
            transaction: tx as any,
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

  // Import formatTimeRemaining from marketUtils if needed, or keep local formatTime for comment timestamps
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

  const topLevelComments = comments
    .filter((c) => !c.parentId)
    .sort((a, b) => b.timestamp - a.timestamp); // Sort newest to oldest (newest first)
  const getReplies = (parentId: string) =>
    comments
      .filter((c) => c.parentId === parentId)
      .sort((a, b) => b.timestamp - a.timestamp); // Sort replies newest to oldest (newest first)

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
          <div className="space-y-3">
            <div>
              <label className="text-sm text-slate-300 mb-2 block">
                Unencrypted Content (Always Visible) - Supports Markdown
              </label>
              <Textarea
                placeholder="This content will always be visible to everyone. Supports markdown, images, links..."
                value={newUnencryptedComment}
                onChange={(e) => setNewUnencryptedComment(e.target.value)}
                className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 min-h-[100px] font-mono text-sm"
              />
              <p className="text-xs text-slate-500 mt-1">
                Use markdown: **bold**, *italic*, [links](url), ![images](url)
              </p>
            </div>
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
                  Add Premium Content (Pay to Decrypt)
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
            {isEncrypted && (
              <div>
                <label className="text-sm text-slate-300 mb-2 block">
                  Premium Content (Encrypted) - Supports Markdown
                </label>
                <Textarea
                  placeholder="This content will be encrypted. Users must pay to decrypt it. Supports markdown, images, links..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 min-h-[100px] font-mono text-sm"
                />
                <p className="text-xs text-slate-500 mt-1">
                  Use markdown: **bold**, *italic*, [links](url), ![images](url)
                </p>
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <Button
              onClick={handleSubmitComment}
              disabled={
                (!newUnencryptedComment.trim() && !newComment.trim()) ||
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
          <EmptyListState
            icon={MessageSquare}
            title="No comments yet. Be the first to share your thoughts!"
          />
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
                    <div className="text-slate-300 space-y-4">
                      {/* Unencrypted Content - Always Visible */}
                      {comment.unencryptedContent && (
                        <div className="border-b border-slate-700 pb-4">
                          <div className="prose prose-invert prose-sm max-w-none">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {comment.unencryptedContent}
                            </ReactMarkdown>
                          </div>
                        </div>
                      )}

                      {/* Premium Content Section */}
                      {comment.isEncrypted || comment.unlockPrice ? (
                        <div className="space-y-3">
                          {/* Pay to Decrypt Section */}
                          <div className="border border-slate-600 rounded-lg p-4 bg-slate-800/30">
                            <div className="flex items-center justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <Lock className="w-4 h-4 text-slate-400" />
                                <span className="text-sm font-semibold text-slate-200">
                                  Premium Content
                                </span>
                                {comment.unlockPrice && (
                                  <span className="text-xs text-slate-400">
                                    {(comment.unlockPrice / 1e9).toFixed(3)} SUI
                                    to unlock
                                  </span>
                                )}
                              </div>
                              {comment.purchasers &&
                                comment.purchasers.length > 0 && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-xs text-slate-400 hover:text-slate-300"
                                    title={`${comment.purchasers.length} user${
                                      comment.purchasers.length > 1 ? "s" : ""
                                    } have purchased access`}
                                  >
                                    <Users className="w-3 h-3 mr-1" />
                                    {comment.purchasers.length}
                                  </Button>
                                )}
                            </div>
                            {(() => {
                              // Check if user has access
                              const isAuthor =
                                account && comment.author === account.address;
                              const hasPurchased =
                                account &&
                                comment.purchasers &&
                                comment.purchasers.includes(account.address);
                              const hasAccess = isAuthor || hasPurchased;
                              const hasDecryptedContent =
                                comment.content && hasAccess;

                              if (hasDecryptedContent) {
                                // Show decrypted content
                                return (
                                  <div className="mt-3 pt-3 border-t border-slate-700">
                                    <div className="prose prose-invert prose-sm max-w-none">
                                      <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                      >
                                        {comment.content}
                                      </ReactMarkdown>
                                    </div>
                                  </div>
                                );
                              }

                              // Show purchase/decrypt UI
                              return (
                                <div className="space-y-2">
                                  {account ? (
                                    <div className="flex gap-2 flex-wrap">
                                      {hasAccess ? (
                                        // User has access - show decrypt button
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
                                      ) : (
                                        // User doesn't have access - show purchase button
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
                                      )}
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
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      ) : // Free comment - show content directly
                      loadingContent.has(comment._id) ? (
                        <div className="flex items-center gap-2 text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading content...
                        </div>
                      ) : (
                        comment.content && (
                          <div className="prose prose-invert prose-sm max-w-none">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {comment.content}
                            </ReactMarkdown>
                          </div>
                        )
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
