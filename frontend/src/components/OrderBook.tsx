"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { TrendingUp, TrendingDown, BookOpen } from "lucide-react";
import { motion } from "framer-motion";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface OrderBookLevel {
  price: number; // In basis points
  amount: number; // In smallest units
  orderCount: number;
}

interface OrderBookData {
  buyOrders: OrderBookLevel[];
  sellOrders: OrderBookLevel[];
}

interface OrderBookProps {
  marketId: string;
}

export function OrderBook({ marketId }: OrderBookProps) {
  const [orderBook, setOrderBook] = useState<OrderBookData>({ buyOrders: [], sellOrders: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadOrderBook();
    const interval = setInterval(loadOrderBook, 10000); // Refresh every 10 seconds
    return () => clearInterval(interval);
  }, [marketId]);

  const loadOrderBook = async () => {
    try {
      const res = await fetch(`${API_URL}/api/limit-orders/market/${marketId}/orderbook`);
      if (res.ok) {
        const data = await res.json();
        setOrderBook(data);
      }
    } catch (error) {
      console.error("Error loading order book:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatPrice = (bps: number) => {
    return (bps / 100).toFixed(1);
  };

  const formatAmount = (amount: number) => {
    return (amount / 1_000_000_000).toFixed(2);
  };

  const getMaxAmount = () => {
    const allAmounts = [...orderBook.buyOrders, ...orderBook.sellOrders].map((o) => o.amount);
    return Math.max(...allAmounts, 1);
  };

  const maxAmount = getMaxAmount();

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
          <BookOpen className="h-5 w-5 text-primary" />
          Order Book
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Sell Orders (Asks) */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <TrendingDown className="h-4 w-4 text-red-500" />
              <h3 className="text-sm font-semibold text-red-500">Sell Orders</h3>
              <Badge variant="outline" className="text-xs">
                {orderBook.sellOrders.length}
              </Badge>
            </div>
            <div className="space-y-1.5">
              {orderBook.sellOrders.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No sell orders
                </p>
              ) : (
                orderBook.sellOrders.slice(0, 10).map((level, idx) => (
                  <motion.div
                    key={`sell-${level.price}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    className="relative overflow-hidden rounded p-2 border border-red-500/20"
                  >
                    {/* Background bar */}
                    <div
                      className="absolute inset-0 bg-gradient-to-r from-red-500/10 to-transparent"
                      style={{ width: `${(level.amount / maxAmount) * 100}%` }}
                    />
                    {/* Content */}
                    <div className="relative flex justify-between text-sm">
                      <span className="font-mono font-medium text-red-500">
                        {formatPrice(level.price)}%
                      </span>
                      <span className="font-mono text-muted-foreground">
                        {formatAmount(level.amount)} SUI
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {level.orderCount} order{level.orderCount !== 1 ? "s" : ""}
                      </span>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>

          {/* Spread Indicator */}
          {orderBook.buyOrders.length > 0 && orderBook.sellOrders.length > 0 && (
            <div className="py-3 border-y border-border/50">
              <div className="text-center">
                <p className="text-xs text-muted-foreground mb-1">Spread</p>
                <p className="text-sm font-mono font-bold">
                  {(
                    (orderBook.sellOrders[0].price - orderBook.buyOrders[0].price) /
                    100
                  ).toFixed(2)}
                  %
                </p>
              </div>
            </div>
          )}

          {/* Buy Orders (Bids) */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="h-4 w-4 text-green-500" />
              <h3 className="text-sm font-semibold text-green-500">Buy Orders</h3>
              <Badge variant="outline" className="text-xs">
                {orderBook.buyOrders.length}
              </Badge>
            </div>
            <div className="space-y-1.5">
              {orderBook.buyOrders.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No buy orders
                </p>
              ) : (
                orderBook.buyOrders.slice(0, 10).map((level, idx) => (
                  <motion.div
                    key={`buy-${level.price}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    className="relative overflow-hidden rounded p-2 border border-green-500/20"
                  >
                    {/* Background bar */}
                    <div
                      className="absolute inset-0 bg-gradient-to-r from-green-500/10 to-transparent"
                      style={{ width: `${(level.amount / maxAmount) * 100}%` }}
                    />
                    {/* Content */}
                    <div className="relative flex justify-between text-sm">
                      <span className="font-mono font-medium text-green-500">
                        {formatPrice(level.price)}%
                      </span>
                      <span className="font-mono text-muted-foreground">
                        {formatAmount(level.amount)} SUI
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {level.orderCount} order{level.orderCount !== 1 ? "s" : ""}
                      </span>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
