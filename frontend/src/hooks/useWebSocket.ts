import { useEffect, useState, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

// Event types matching backend
export interface MarketEvent {
  type: 'market_created' | 'market_resolved' | 'market_updated';
  marketId: string;
  timestamp: number;
  data: any;
}

export interface TradeEvent {
  type: 'trade_executed';
  marketId: string;
  trader: string;
  side: 'yes' | 'no';
  amount: number;
  newProbability: number;
  timestamp: number;
}

export interface ProbabilityUpdate {
  type: 'probability_update';
  marketId: string;
  probabilityYes: number;
  qYes: number;
  qNo: number;
  timestamp: number;
}

export interface ActivityEvent {
  type: 'activity';
  id: string;
  message: string;
  marketId?: string;
  marketStatement?: string;
  timestamp: number;
  icon: 'trade' | 'market' | 'resolution';
}

export type WebSocketEvent = MarketEvent | TradeEvent | ProbabilityUpdate | ActivityEvent;

interface UseWebSocketReturn {
  connected: boolean;
  activityFeed: ActivityEvent[];
  subscribe: (marketId: string) => void;
  unsubscribe: (marketId: string) => void;
  onMarketCreated: (callback: (event: MarketEvent) => void) => () => void;
  onMarketResolved: (callback: (event: MarketEvent) => void) => () => void;
  onMarketUpdated: (callback: (event: MarketEvent) => void) => () => void;
  onTradeExecuted: (callback: (event: TradeEvent) => void) => () => void;
  onProbabilityUpdate: (callback: (event: ProbabilityUpdate) => void) => () => void;
  onMarketUpdate: (callback: (event: ProbabilityUpdate) => void) => () => void;
}

const MAX_ACTIVITY_ITEMS = 50;

export function useWebSocket(): UseWebSocketReturn {
  const [connected, setConnected] = useState(false);
  const [activityFeed, setActivityFeed] = useState<ActivityEvent[]>([]);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    console.log('🔌 [WebSocket] Initializing connection to', API_URL);

    // Create socket connection
    const socket = io(API_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    // Connection handlers
    socket.on('connect', () => {
      console.log('✅ [WebSocket] Connected to server');
      setConnected(true);
    });

    socket.on('connected', (data: { message: string; timestamp: number }) => {
      console.log('📡 [WebSocket]', data.message);
    });

    socket.on('disconnect', () => {
      console.log('🔌 [WebSocket] Disconnected from server');
      setConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('❌ [WebSocket] Connection error:', error.message);
      setConnected(false);
    });

    // Activity feed handler
    socket.on('activity_feed', (event: ActivityEvent) => {
      console.log('📢 [WebSocket] Activity:', event.message);
      setActivityFeed((prev) => {
        const updated = [event, ...prev];
        // Keep only the most recent items
        return updated.slice(0, MAX_ACTIVITY_ITEMS);
      });
    });

    // Cleanup on unmount
    return () => {
      console.log('🛑 [WebSocket] Cleaning up connection');
      socket.disconnect();
    };
  }, []);

  // Subscribe to a specific market's updates
  const subscribe = useCallback((marketId: string) => {
    if (socketRef.current) {
      console.log('📡 [WebSocket] Subscribing to market:', marketId);
      socketRef.current.emit('subscribe_market', marketId);
    }
  }, []);

  // Unsubscribe from a specific market
  const unsubscribe = useCallback((marketId: string) => {
    if (socketRef.current) {
      console.log('📡 [WebSocket] Unsubscribing from market:', marketId);
      socketRef.current.emit('unsubscribe_market', marketId);
    }
  }, []);

  // Event listener helpers
  const onMarketCreated = useCallback(
    (callback: (event: MarketEvent) => void) => {
      if (!socketRef.current) return () => {};

      socketRef.current.on('market_created', callback);
      return () => {
        socketRef.current?.off('market_created', callback);
      };
    },
    []
  );

  const onMarketResolved = useCallback(
    (callback: (event: MarketEvent) => void) => {
      if (!socketRef.current) return () => {};

      socketRef.current.on('market_resolved', callback);
      return () => {
        socketRef.current?.off('market_resolved', callback);
      };
    },
    []
  );

  const onMarketUpdated = useCallback(
    (callback: (event: MarketEvent) => void) => {
      if (!socketRef.current) return () => {};

      socketRef.current.on('market_updated', callback);
      return () => {
        socketRef.current?.off('market_updated', callback);
      };
    },
    []
  );

  const onTradeExecuted = useCallback(
    (callback: (event: TradeEvent) => void) => {
      if (!socketRef.current) return () => {};

      socketRef.current.on('trade_executed', callback);
      return () => {
        socketRef.current?.off('trade_executed', callback);
      };
    },
    []
  );

  const onProbabilityUpdate = useCallback(
    (callback: (event: ProbabilityUpdate) => void) => {
      if (!socketRef.current) return () => {};

      socketRef.current.on('probability_update', callback);
      return () => {
        socketRef.current?.off('probability_update', callback);
      };
    },
    []
  );

  const onMarketUpdate = useCallback(
    (callback: (event: ProbabilityUpdate) => void) => {
      if (!socketRef.current) return () => {};

      socketRef.current.on('market_update', callback);
      return () => {
        socketRef.current?.off('market_update', callback);
      };
    },
    []
  );

  return {
    connected,
    activityFeed,
    subscribe,
    unsubscribe,
    onMarketCreated,
    onMarketResolved,
    onMarketUpdated,
    onTradeExecuted,
    onProbabilityUpdate,
    onMarketUpdate,
  };
}
