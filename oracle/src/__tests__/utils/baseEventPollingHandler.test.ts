import { BaseEventPollingHandler } from '../../utils/baseEventPollingHandler';
import { SuiClient, SuiEvent } from '@mysten/sui/client';
import cursorDbClient from '../../mongodb/cursorDbClient';

// Mock cursorDbClient
jest.mock('../../mongodb/cursorDbClient', () => ({
  getLatestCursor: jest.fn(),
  saveLatestCursor: jest.fn(),
}));

// Mock logger
jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    verbose: jest.fn(),
  },
}));

// Create a concrete implementation for testing
class TestEventPollingHandler extends BaseEventPollingHandler {
  private handleEventMock: jest.Mock;

  constructor(client: SuiClient, packageId: string, pollingIntervalMs: number) {
    super(client, packageId, pollingIntervalMs);
    this.handleEventMock = jest.fn();
  }

  protected getEventTypes(): string[] {
    return ['test::event::TestEvent'];
  }

  protected async handleEvent(eventType: string, event: SuiEvent): Promise<void> {
    await this.handleEventMock(eventType, event);
  }

  // Expose for testing
  public getHandleEventMock() {
    return this.handleEventMock;
  }
}

describe('BaseEventPollingHandler', () => {
  let mockSuiClient: jest.Mocked<SuiClient>;
  let handler: TestEventPollingHandler;
  const packageId = '0x123';
  const pollingInterval = 1000;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    mockSuiClient = {
      queryEvents: jest.fn(),
    } as any;

    handler = new TestEventPollingHandler(mockSuiClient, packageId, pollingInterval);
  });

  afterEach(() => {
    jest.useRealTimers();
    handler.stop();
  });

  describe('start', () => {
    it('should start polling', async () => {
      (cursorDbClient.getLatestCursor as jest.Mock).mockResolvedValue(null);
      mockSuiClient.queryEvents = jest.fn().mockResolvedValue({
        data: [],
        hasNextPage: false,
        nextCursor: null,
      });

      handler.start();
      // Run only the first timer to avoid infinite loop
      await jest.advanceTimersByTimeAsync(0);
      
      expect(handler.getIsRunning()).toBe(true);
      handler.stop();
    });

    it('should not start if already running', () => {
      (cursorDbClient.getLatestCursor as jest.Mock).mockResolvedValue(null);
      mockSuiClient.queryEvents = jest.fn().mockResolvedValue({
        data: [],
        hasNextPage: false,
        nextCursor: null,
      });

      handler.start();
      handler.start(); // Try to start again

      expect(handler.getIsRunning()).toBe(true);
    });
  });

  describe('stop', () => {
    it('should stop polling', () => {
      (cursorDbClient.getLatestCursor as jest.Mock).mockResolvedValue(null);
      mockSuiClient.queryEvents = jest.fn().mockResolvedValue({
        data: [],
        hasNextPage: false,
        nextCursor: null,
      });

      handler.start();
      handler.stop();

      expect(handler.getIsRunning()).toBe(false);
    });
  });

  describe('executeEventJob', () => {
    it('should process events and save cursor', async () => {
      const mockEvents: SuiEvent[] = [
        { id: { eventSeq: '1' }, type: 'test::event::TestEvent' } as SuiEvent,
        { id: { eventSeq: '2' }, type: 'test::event::TestEvent' } as SuiEvent,
      ];

      mockSuiClient.queryEvents = jest.fn().mockResolvedValue({
        data: mockEvents,
        hasNextPage: false,
        nextCursor: 'next-cursor-123',
      });

      const result = await handler['executeEventJob']('test::event::TestEvent', null);

      expect(result.cursor).toBe('next-cursor-123');
      expect(result.hasNextPage).toBe(false);
      expect(handler.getHandleEventMock()).toHaveBeenCalledTimes(2);
      expect(cursorDbClient.saveLatestCursor).toHaveBeenCalledWith(
        'test::event::TestEvent',
        'next-cursor-123'
      );
    });

    it('should handle empty event list', async () => {
      mockSuiClient.queryEvents = jest.fn().mockResolvedValue({
        data: [],
        hasNextPage: false,
        nextCursor: null,
      });

      const result = await handler['executeEventJob']('test::event::TestEvent', null);

      expect(result.cursor).toBeNull();
      expect(result.hasNextPage).toBe(false);
      expect(handler.getHandleEventMock()).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      mockSuiClient.queryEvents = jest.fn().mockRejectedValue(new Error('Network error'));

      // executeEventJob catches errors and returns a result instead of throwing
      const result = await handler['executeEventJob']('test::event::TestEvent', null);
      
      expect(result.cursor).toBeNull();
      expect(result.hasNextPage).toBe(false);
      expect(handler.getHandleEventMock()).not.toHaveBeenCalled();
    });
  });
});

