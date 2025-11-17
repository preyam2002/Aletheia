"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Lock, Eye, Clock, CheckCircle, XCircle, AlertCircle, Shield } from "lucide-react";
import { useCurrentAccount } from "@mysten/dapp-kit";
import { useToast } from "@/hooks/useToast";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface SealedOrder {
  orderId: string;
  marketId: string;
  status: "active" | "matched" | "revealed" | "cancelled" | "expired";
  revealTime: "immediate" | "resolution" | "never";
  createdAt: string;
  expiresAt: string;
  matchedAt?: string;
  revealedAt?: string;
  revealedData?: {
    outcome: "yes" | "no";
    limitPrice: number;
    amount: number;
    orderType: "buy" | "sell";
  };
}

interface UserSealedOrdersProps {
  marketId?: string; // Optional: filter by market
}

export function UserSealedOrders({ marketId }: UserSealedOrdersProps) {
  const account = useCurrentAccount();
  const { showToast } = useToast();
  const [orders, setOrders] = useState<SealedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState<string | null>(null);

  useEffect(() => {
    if (account?.address) {
      loadOrders();

      // Auto-refresh every 10 seconds
      const interval = setInterval(loadOrders, 10000);
      return () => clearInterval(interval);
    } else {
      setLoading(false);
    }
  }, [account?.address, marketId]);

  const loadOrders = async () => {
    if (!account?.address) return;

    try {
      const res = await fetch(`${API_URL}/api/sealed-orders/user/${account.address}`);
      if (res.ok) {
        const data = await res.json();

        // Filter by marketId if provided
        let filteredOrders = data.orders;
        if (marketId) {
          filteredOrders = filteredOrders.filter((o: SealedOrder) => o.marketId === marketId);
        }

        setOrders(filteredOrders);
      }
    } catch (error) {
      console.error("Error loading sealed orders:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async (orderId: string) => {
    if (!account?.address) return;

    setCancelling(orderId);
    try {
      const res = await fetch(`${API_URL}/api/sealed-orders/cancel/${orderId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userAddress: account.address }),
      });

      if (res.ok) {
        showToast("Sealed order cancelled", "success");
        loadOrders();
      } else {
        const error = await res.json();
        showToast(error.error || "Failed to cancel order", "error");
      }
    } catch (error) {
      showToast("Failed to cancel order", "error");
    } finally {
      setCancelling(null);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "active":
        return <Clock className="h-4 w-4 text-blue-500 animate-pulse" />;
      case "matched":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "revealed":
        return <Eye className="h-4 w-4 text-purple-500" />;
      case "cancelled":
        return <XCircle className="h-4 w-4 text-red-500" />;
      case "expired":
        return <AlertCircle className="h-4 w-4 text-orange-500" />;
      default:
        return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "border-blue-500/50 bg-blue-500/10";
      case "matched":
        return "border-green-500/50 bg-green-500/10";
      case "revealed":
        return "border-purple-500/50 bg-purple-500/10";
      case "cancelled":
        return "border-red-500/50 bg-red-500/10";
      case "expired":
        return "border-orange-500/50 bg-orange-500/10";
      default:
        return "";
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString() + " " + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (!account) {
    return (
      <Card className="glassmorphic">
        <CardContent className="py-8 text-center text-muted-foreground">
          Connect your wallet to view sealed orders
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card className="glassmorphic">
        <CardContent className="py-12 flex items-center justify-center">
          <Spinner size="lg" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="glassmorphic border-primary/20 shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          Your Sealed Orders
          {orders.length > 0 && (
            <Badge variant="outline" className="ml-auto">
              {orders.filter(o => o.status === "active").length} Active
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {orders.length === 0 ? (
          <div className="text-center py-8">
            <Lock className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground">No sealed orders yet</p>
            <p className="text-xs text-muted-foreground mt-2">
              Create a sealed order to trade privately
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <div
                key={order.orderId}
                className={`p-4 rounded-lg border ${getStatusColor(order.status)} transition-all duration-200 hover:shadow-md`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    {getStatusIcon(order.status)}
                    <span className="font-semibold text-sm capitalize">
                      {order.status}
                    </span>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {order.revealTime === "resolution" ? "📅 Reveals at resolution" :
                     order.revealTime === "immediate" ? "⚡ Reveals immediately" :
                     "🔒 Fully private"}
                  </Badge>
                </div>

                {/* Revealed Data (if available) */}
                {order.status === "revealed" && order.revealedData && (
                  <div className="mb-3 p-3 bg-muted/30 rounded border border-border/50">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-muted-foreground">Type:</span>
                        <span className="ml-2 font-semibold">
                          {order.revealedData.orderType.toUpperCase()} {order.revealedData.outcome.toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Price:</span>
                        <span className="ml-2 font-semibold font-data">
                          {(order.revealedData.limitPrice / 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-muted-foreground">Amount:</span>
                        <span className="ml-2 font-semibold font-data">
                          {(order.revealedData.amount / 1_000_000_000).toFixed(2)} SUI
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Encrypted indicator */}
                {order.status === "active" && (
                  <Alert className="mb-3 py-2 border-primary/30 bg-primary/5">
                    <Lock className="h-3 w-3 text-primary" />
                    <AlertDescription className="text-xs">
                      Order details are encrypted and hidden
                    </AlertDescription>
                  </Alert>
                )}

                {/* Timestamps */}
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex justify-between">
                    <span>Created:</span>
                    <span>{formatDate(order.createdAt)}</span>
                  </div>
                  {order.status === "active" && (
                    <div className="flex justify-between">
                      <span>Expires:</span>
                      <span>{formatDate(order.expiresAt)}</span>
                    </div>
                  )}
                  {order.matchedAt && (
                    <div className="flex justify-between">
                      <span>Matched:</span>
                      <span>{formatDate(order.matchedAt)}</span>
                    </div>
                  )}
                  {order.revealedAt && (
                    <div className="flex justify-between">
                      <span>Revealed:</span>
                      <span>{formatDate(order.revealedAt)}</span>
                    </div>
                  )}
                </div>

                {/* Actions */}
                {order.status === "active" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCancel(order.orderId)}
                    disabled={cancelling === order.orderId}
                    className="w-full mt-3"
                  >
                    {cancelling === order.orderId ? "Cancelling..." : "Cancel Order"}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
