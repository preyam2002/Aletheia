import { EventIndexer } from '../../services/EventIndexer';
import { SuiClient } from '@mysten/sui/client';
import { CursorClient } from '../../services/cursorClient';

// Mock dependencies
jest.mock('../../services/cursorClient');
jest.mock('../../services/eventHandlers', () => ({
  handleMarketCreatedEvents: jest.fn().mockResolvedValue(undefined),
  handleSharesPurchasedEvents: jest.fn().mockResolvedValue(undefined),
  handleSharesSoldEvents: jest.fn().mockResolvedValue(undefined),
  handleMarketResolvedEvents: jest.fn().mockResolvedValue(undefined),
}));

describe('EventIndexer', () => {
  let mockSuiClient: jest.Mocked<SuiClient>;
  let mockCursorClient: jest.Mocked<CursorClient>;
  let eventIndexer: EventIndexer;
  const packageId = '0x123';
  const pollingInterval = 1000;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Mock SuiClient
    mockSuiClient = {
      queryEvents: jest.fn(),
    } as any;

    // Mock CursorClient
    mockCursorClient = {
      getCursor: jest.fn().mockResolvedValue(null),
      saveCursor: jest.fn().mockResolvedValue(undefined),
    } as any;

    (CursorClient as jest.Mock).mockImplementation(() => mockCursorClient);

    eventIndexer = new EventIndexer(mockSuiClient, packageId, pollingInterval);
  });

  afterEach(() => {
    jest.useRealTimers();
    if (eventIndexer) {
      eventIndexer.stop();
    }
  });

  describe('constructor', () => {
    it('should initialize with correct parameters', () => {
      const status = eventIndexer.getStatus();

      expect(status.packageId).toBe(packageId);
      expect(status.pollingIntervalMs).toBe(pollingInterval);
      expect(status.isRunning).toBe(false);
      expect(status.eventTypesTracked).toBeGreaterThan(0);
    });

    it('should register event trackers', () => {
      const status = eventIndexer.getStatus();

      expect(status.eventTypes).toContain(`${packageId}::lmsr_market::MarketCreated`);
      expect(status.eventTypes).toContain(`${packageId}::lmsr_market::SharesPurchased`);
    });
  });

  describe('start', () => {
    it('should start polling', () => {
      mockSuiClient.queryEvents = jest.fn().mockResolvedValue({
        data: [],
        hasNextPage: false,
        nextCursor: null,
      });

      eventIndexer.start();

      const status = eventIndexer.getStatus();
      expect(status.isRunning).toBe(true);
    });

    it('should not start if already running', () => {
      mockSuiClient.queryEvents = jest.fn().mockResolvedValue({
        data: [],
        hasNextPage: false,
        nextCursor: null,
      });

      eventIndexer.start();
      eventIndexer.start(); // Try to start again

      const status = eventIndexer.getStatus();
      expect(status.isRunning).toBe(true);
    });
  });

  describe('stop', () => {
    it('should stop polling', () => {
      mockSuiClient.queryEvents = jest.fn().mockResolvedValue({
        data: [],
        hasNextPage: false,
        nextCursor: null,
      });

      eventIndexer.start();
      eventIndexer.stop();

      const status = eventIndexer.getStatus();
      expect(status.isRunning).toBe(false);
    });
  });

  describe('getStatus', () => {
    it('should return current status', () => {
      const status = eventIndexer.getStatus();

      expect(status).toHaveProperty('isRunning');
      expect(status).toHaveProperty('packageId');
      expect(status).toHaveProperty('pollingIntervalMs');
      expect(status).toHaveProperty('eventTypesTracked');
      expect(status).toHaveProperty('eventTypes');
    });
  });
});





