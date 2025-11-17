"use client";

import { useState, useEffect } from "react";
import { useCurrentAccount } from "@mysten/dapp-kit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Clock, X, TrendingUp, TrendingDown, CheckCircle2, XCircle } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { motion, AnimatePresence } from "framer-motion";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface LimitOrder {
  orderId: string;
  marketId: string;
  outcome: "yes" | "no";
  limitPrice: number;
  amount: number;
  orderType: "buy" | "sell";
  status: string;
  filledAmount: number;
  createdAt: number;
  expiresAt: number;
}

interface UserLimitOrdersProps {
  marketId?: string;
}

export function UserLimitOrders({ marketId }: UserLimitOrdersProps) {
  const account = useCurrentAccount();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<LimitOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    if (account) {
      loadOrders();
      const interval = setInterval(loadOrders, 10000); // Refresh every 10 seconds
      return () => clearInterval(interval);
    } else {
      setOrders([]);
      setLoading(false);
    }
  }, [account, marketId]);

  const loadOrders = async () => {
    if (!account) return;

    try {
      let url = `${API_URL}/api/limit-orders/user/${account.address}?status=active`;
      if (marketId) {
        url += `&marketId=${marketId}`;
      }

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch (error) {
      console.error("Error loading orders:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!account) return;

    setCancellingId(orderId);

    try {
      const res = await fetch(`${API_URL}/api/limit-orders/cancel/${orderId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userAddress: account.address }),
      });

      if (res.ok) {
        showToast("Order cancelled successfully", "success");
        loadOrders();
      } else {
        const error = await res.json();
        showToast(error.error || "Failed to cancel order", "error");
      }
    } catch (error) {
      console.error("Error cancelling order:", error);
      showToast("Failed to cancel order", "error");
    } finally {
      setCancellingId(null);
    }
  };

  const formatPrice = (bps: number) => {
    return (bps / 100).toFixed(1);
  };

  const formatAmount = (amount: number) => {
    return (amount / 1_000_000_000).toFixed(2);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return (
          <Badge variant="outline" className="text-blue-500 border-blue-500">
            <Clock className="h-3 w-3 mr-1" />
            Active
          </Badge>
        );
      case "filled":
        return (
          <Badge variant="outline" className="text-green-500 border-green-500">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Filled
          </Badge>
        );
      case "partially_filled":
        return (
          <Badge variant="outline" className="text-yellow-500 border-yellow-500">
            <Clock className="h-3 w-3 mr-1" />
            Partial
          </Badge>
        );
      case "cancelled":
        return (
          <Badge variant="outline" className="text-gray-500 border-gray-500">
            <XCircle className="h-3 w-3 mr-1" />
            Cancelled
          </Badge>
        );
      case "expired":
        return (
          <Badge variant="outline" className="text-red-500 border-red-500">
            <XCircle className="h-3 w-3 mr-1" />
            Expired
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getTimeRemaining = (expiresAt: number) => {
    const now = Date.now();
    const remaining = expiresAt - now;

    if (remaining < 0) return "Expired";

    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));

    if (hours > 24) {
      return `${Math.floor(hours / 24)}d ${hours % 24}h`;
    } else if (hours > 0) {
      return `${hours}h ${minutes}m`;
    } else {
      return `${minutes}m`;
    }
  };

  if (!account) {
    return (
      <Card className="glassmorphic">
        <CardContent className="text-center py-12">
          <Clock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <p className="text-muted-foreground">
            Connect your wallet to view your limit orders
          </p>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card className="glassmorphic">
        <CardContent className="flex items-center justify-center py-12">
          <Spinner size="lg" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-primary" />
          Your Active Limit Orders
          {orders.length > 0 && (
            <Badge variant="secondary">{orders.length}</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {orders.length === 0 ? (
          <div className="text-center py-12">
            <Clock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-muted-foreground">No active limit orders</p>
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {orders.map((order, index) => (
                <motion.div
                  key={order.orderId}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ delay: index * 0.05 }}
                  className="p-4 bg-muted/30 rounded-lg border border-border"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                      {order.orderType === "buy" ? (
                        <TrendingUp className="h-5 w-5 text-green-500" />
                      ) : (
                        <TrendingDown className="h-5 w-5 text-red-500" />
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">
                            {order.orderType.toUpperCase()} {order.outcome.toUpperCase()}
                          </span>
                          <Badge
                            variant="outline"
                            className={
                              order.outcome === "yes"
                                ? "text-green-500 border-green-500"
                                : "text-red-500 border-red-500"
                            }
                          >
                            {order.outcome.toUpperCase()}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          ID: {order.orderId.slice(0, 8)}...
                        </p>
                      </div>
                    </div>
                    {getStatusBadge(order.status)}
                  </div>

                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Limit Price</p>
                      <p className="font-mono font-bold text-lg">
                        {formatPrice(order.limitPrice)}%
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Amount</p>
                      <p className="font-mono font-bold text-lg">
                        {formatAmount(order.amount)} SUI
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-3">
                    <span>Created: {new Date(order.createdAt).toLocaleDateString()}</span>
                    <span>Expires: {getTimeRemaining(order.expiresAt)}</span>
                  </div>

                  {order.status === "active" || order.status === "partially_filled" ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      className="w-full"
                      onClick={() => handleCancelOrder(order.orderId)}
                      disabled={cancellingId === order.orderId}
                    >
                      {cancellingId === order.orderId ? (
                        <>
                          <Spinner size="sm" className="mr-2" />
                          Cancelling...
                        </>
                      ) : (
                        <>
                          <X className="h-4 w-4 mr-2" />
                          Cancel Order
                        </>
                      )}
                    </Button>
                  ) : null}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
