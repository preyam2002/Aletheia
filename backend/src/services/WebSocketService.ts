import { Server as SocketIOServer } from 'socket.io';
import { Server as HttpServer } from 'http';

// Event types for real-time updates
export interface MarketEvent {
  type: 'market_created' | 'market_resolved' | 'market_updated';
  marketId: string;
  timestamp: number;
  data: unknown;
}

export interface TradeEvent {
  type: 'trade_executed';
  marketId: string;
  trader: string;
  outcomeName: string; // e.g., "YES", "NO", "Option 1", etc.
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

export class WebSocketService {
  private io: SocketIOServer;
  private connectedClients: number = 0;

  constructor(httpServer: HttpServer) {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: process.env.FRONTEND_URL || 'http://localhost:4000',
        methods: ['GET', 'POST'],
      },
      transports: ['websocket', 'polling'],
    });

    this.setupEventHandlers();
  }

  private setupEventHandlers() {
    this.io.on('connection', (socket) => {
      this.connectedClients++;
      console.log(`🔌 [WebSocket] Client connected (${this.connectedClients} total)`);
      console.log(`   Socket ID: ${socket.id}`);

      // Send connection success
      socket.emit('connected', {
        message: 'Connected to Aletheia real-time updates',
        timestamp: Date.now(),
      });

      // Handle market subscription
      socket.on('subscribe_market', (marketId: string) => {
        console.log(`📡 [WebSocket] Client ${socket.id} subscribed to market: ${marketId}`);
        socket.join(`market:${marketId}`);
      });

      // Handle market unsubscription
      socket.on('unsubscribe_market', (marketId: string) => {
        console.log(`📡 [WebSocket] Client ${socket.id} unsubscribed from market: ${marketId}`);
        socket.leave(`market:${marketId}`);
      });

      // Handle disconnection
      socket.on('disconnect', () => {
        this.connectedClients--;
        console.log(`🔌 [WebSocket] Client disconnected (${this.connectedClients} remaining)`);
      });
    });
  }

  // Broadcast new market creation
  public broadcastMarketCreated(marketId: string, statement: string, creator: string) {
    const event: MarketEvent = {
      type: 'market_created',
      marketId,
      timestamp: Date.now(),
      data: { statement, creator },
    };

    const activityEvent: ActivityEvent = {
      type: 'activity',
      id: `market_${marketId}_${Date.now()}`,
      message: `New market created: ${statement.substring(0, 80)}${statement.length > 80 ? '...' : ''}`,
      marketId,
      marketStatement: statement,
      timestamp: Date.now(),
      icon: 'market',
    };

    this.io.emit('market_created', event);
    this.io.emit('activity_feed', activityEvent);
    console.log(`📢 [WebSocket] Broadcasted market_created: ${marketId}`);
  }

  // Broadcast market resolution
  public broadcastMarketResolved(marketId: string, winningOutcomeIndex: number, winningOutcomeName: string, statement: string) {
    const event: MarketEvent = {
      type: 'market_resolved',
      marketId,
      timestamp: Date.now(),
      data: { winningOutcomeIndex, winningOutcomeName },
    };

    const activityEvent: ActivityEvent = {
      type: 'activity',
      id: `resolved_${marketId}_${Date.now()}`,
      message: `Market resolved as ${winningOutcomeName}: ${statement.substring(0, 60)}${statement.length > 60 ? '...' : ''}`,
      marketId,
      marketStatement: statement,
      timestamp: Date.now(),
      icon: 'resolution',
    };

    this.io.emit('market_resolved', event);
    this.io.to(`market:${marketId}`).emit('market_resolved', event);
    this.io.emit('activity_feed', activityEvent);
    console.log(`📢 [WebSocket] Broadcasted market_resolved: ${marketId} -> ${winningOutcomeName} (index: ${winningOutcomeIndex})`);
  }

  // Broadcast trade execution
  public broadcastTrade(
    marketId: string,
    trader: string,
    outcomeName: string,
    amount: number,
    newProbability: number,
    statement: string
  ) {
    const event: TradeEvent = {
      type: 'trade_executed',
      marketId,
      trader,
      outcomeName,
      amount,
      newProbability,
      timestamp: Date.now(),
    };

    const activityEvent: ActivityEvent = {
      type: 'activity',
      id: `trade_${marketId}_${Date.now()}`,
      message: `${outcomeName.toUpperCase()} trade: ${(amount / 1_000_000_000).toFixed(2)} SUI on "${statement.substring(0, 50)}${statement.length > 50 ? '...' : ''}"`,
      marketId,
      marketStatement: statement,
      timestamp: Date.now(),
      icon: 'trade',
    };

    this.io.emit('trade_executed', event);
    this.io.to(`market:${marketId}`).emit('trade_executed', event);
    this.io.emit('activity_feed', activityEvent);
    console.log(`📢 [WebSocket] Broadcasted trade: ${marketId} - ${outcomeName.toUpperCase()} ${(amount / 1_000_000_000).toFixed(2)} SUI`);
  }

  // Broadcast probability update (for specific market subscribers)
  public broadcastProbabilityUpdate(
    marketId: string,
    probabilityYes: number,
    qYes: number,
    qNo: number
  ) {
    const event: ProbabilityUpdate = {
      type: 'probability_update',
      marketId,
      probabilityYes,
      qYes,
      qNo,
      timestamp: Date.now(),
    };

    // Only send to subscribers of this specific market
    this.io.to(`market:${marketId}`).emit('probability_update', event);
    // Also broadcast to all clients for market list updates
    this.io.emit('market_update', event);
  }

  // Broadcast general market update (for sealed markets and other updates)
  public broadcastMarketUpdate(marketId: string) {
    const event: MarketEvent = {
      type: 'market_updated',
      marketId,
      timestamp: Date.now(),
      data: {},
    };

    this.io.emit('market_update', event);
    this.io.to(`market:${marketId}`).emit('market_update', event);
    console.log(`📢 [WebSocket] Broadcasted market_update: ${marketId}`);
  }

  // Broadcast early resolution request updates
  public broadcastEarlyResolutionRequested(
    marketId: string,
    requester: string,
    sealBlobId: string,
    statement?: string
  ) {
    const shortAddress =
      requester.length > 10
        ? `${requester.slice(0, 6)}...${requester.slice(-4)}`
        : requester;

    const updateEvent: MarketEvent = {
      type: 'market_updated',
      marketId,
      timestamp: Date.now(),
      data: {
        hasEarlyResolutionRequest: true,
        earlyResolutionRequester: requester,
        earlyResolutionSealUrl: sealBlobId,
      },
    };

    this.io.emit('market_updated', updateEvent);
    this.io.to(`market:${marketId}`).emit('market_updated', updateEvent);

    const activityEvent: ActivityEvent = {
      type: 'activity',
      id: `early_resolution_${marketId}_${Date.now()}`,
      message: `Early resolution requested by ${shortAddress}`,
      marketId,
      marketStatement: statement,
      timestamp: Date.now(),
      icon: 'resolution',
    };

    this.io.emit('activity_feed', activityEvent);
  }

  // Get connection stats
  public getStats() {
    return {
      connectedClients: this.connectedClients,
      timestamp: Date.now(),
    };
  }

  // Graceful shutdown
  public close() {
    console.log('🛑 [WebSocket] Closing WebSocket server...');
    this.io.close();
  }
}

// Singleton instance
let wsService: WebSocketService | null = null;

export function initializeWebSocketService(httpServer: HttpServer): WebSocketService {
  if (!wsService) {
    wsService = new WebSocketService(httpServer);
    console.log('✅ [WebSocket] WebSocket service initialized');
  }
  return wsService;
}

export function getWebSocketService(): WebSocketService | null {
  return wsService;
}
