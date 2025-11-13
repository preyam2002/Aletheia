'use client';

import { useEffect, useState } from 'react';
import { useCurrentAccount, useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { MessageSquare, Send, Trash2, Reply, Loader2 } from 'lucide-react';
import { uploadToWalrus } from '@/lib/walrus';
import { fetchFromWalrus } from '@/lib/walrus';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';
const COMMENT_REGISTRY_ID = process.env.NEXT_PUBLIC_COMMENT_REGISTRY_ID || '';

interface Comment {
  _id: string;
  commentId: number;
  marketId: string;
  author: string;
  walrusCid: string;
  content?: string;
  timestamp: number;
  parentId?: number;
}

interface CommentSectionProps {
  marketId: string;
}

export function CommentSection({ marketId }: CommentSectionProps) {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<number | null>(null);
  const [loadingContent, setLoadingContent] = useState<Set<string>>(new Set());

  // Fetch comments from backend
  useEffect(() => {
    const fetchComments = async () => {
      try {
        setLoading(true);
        const response = await fetch(`${API_URL}/api/comments/${marketId}`);
        if (!response.ok) throw new Error('Failed to fetch comments');
        const data = await response.json();
        setComments(data);

        // Fetch content from Walrus for each comment
        data.forEach(async (comment: Comment) => {
          if (comment.walrusCid && !comment.content) {
            setLoadingContent((prev) => new Set(prev).add(comment._id));
            try {
              const content = await fetchFromWalrus(comment.walrusCid);
              setComments((prevComments) =>
                prevComments.map((c) =>
                  c._id === comment._id ? { ...c, content } : c
                )
              );
            } catch (error) {
              console.error('Error fetching comment content:', error);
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
        console.error('Error fetching comments:', error);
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

      // Upload comment to Walrus
      const { cid: blobId } = await uploadToWalrus(newComment);

      if (!COMMENT_REGISTRY_ID) {
        alert('Comment registry not configured. Please deploy the comments contract first.');
        return;
      }

      // Call Sui contract
      const tx = new Transaction();
      tx.moveCall({
        target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::comments::post_comment`,
        arguments: [
          tx.object(COMMENT_REGISTRY_ID),
          tx.pure.id(marketId),
          tx.pure.string(blobId),
          replyingTo !== null ? tx.pure.option('u64', replyingTo) : tx.pure.option('u64', null),
        ],
      });

      await new Promise<void>((resolve, reject) => {
        signAndExecute(
          {
            transaction: tx,
          },
          {
            onSuccess: () => {
              setNewComment('');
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
              console.error('Transaction failed:', error);
              alert('Failed to post comment. Please try again.');
              reject(error);
            },
          }
        );
      });
    } catch (error) {
      console.error('Error submitting comment:', error);
      alert('Failed to post comment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!account || !confirm('Are you sure you want to delete this comment?')) return;

    try {
      if (!COMMENT_REGISTRY_ID) {
        alert('Comment registry not configured.');
        return;
      }

      const tx = new Transaction();
      tx.moveCall({
        target: `${process.env.NEXT_PUBLIC_PACKAGE_ID}::comments::delete_comment`,
        arguments: [
          tx.object(COMMENT_REGISTRY_ID),
          tx.pure.id(marketId),
          tx.pure.u64(commentId),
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
      console.error('Error deleting comment:', error);
      alert('Failed to delete comment.');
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
    return 'just now';
  };

  const topLevelComments = comments.filter((c) => !c.parentId);
  const getReplies = (parentId: number) =>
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
          <div className="flex justify-end">
            <Button
              onClick={handleSubmitComment}
              disabled={!newComment.trim() || submitting}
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
                      <div className="flex gap-2">
                        {account && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setReplyingTo(comment.commentId)}
                            className="text-xs text-slate-400 hover:text-gray-300"
                          >
                            <Reply className="w-3 h-3 mr-1" />
                            Reply
                          </Button>
                        )}
                        {account?.address === comment.author && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteComment(comment.commentId)}
                            className="text-xs text-slate-400 hover:text-gray-300"
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="text-slate-300">
                      {loadingContent.has(comment._id) ? (
                        <div className="flex items-center gap-2 text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading content...
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap">{comment.content || 'Content unavailable'}</p>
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
                          {account?.address === reply.author && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteComment(reply.commentId)}
                              className="text-xs text-slate-400 hover:text-gray-300"
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                        <div className="text-slate-300 text-sm">
                          {loadingContent.has(reply._id) ? (
                            <div className="flex items-center gap-2 text-slate-500">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Loading...
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap">{reply.content || 'Content unavailable'}</p>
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
