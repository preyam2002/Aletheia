import {
  extractTransactionError,
  extractDetailedError,
  withRetry,
  formatErrorMessage,
  isTransactionSuccessful,
  extractTransactionResultError,
  isRetriableLockError,
} from '@/lib/utils';

describe('Utils Extended', () => {
  describe('extractTransactionError', () => {
    it('should handle user rejection', () => {
      const error = new Error('User rejected the request');
      expect(extractTransactionError(error)).toBe('Transaction rejected by user');
    });

    it('should handle insufficient gas', () => {
      const error = new Error('insufficient gas');
      expect(extractTransactionError(error)).toContain('Insufficient gas');
    });

    it('should handle Move abort errors', () => {
      const error = new Error('MoveAbort(123)');
      expect(extractTransactionError(error)).toContain('Move abort code 123');
    });

    it('should handle ENotWinner error', () => {
      const error = new Error('ENotWinner');
      expect(extractTransactionError(error)).toContain("don't have any winning shares");
    });

    it('should handle EAlreadyResolved error', () => {
      const error = new Error('EAlreadyResolved');
      expect(extractTransactionError(error)).toContain('already resolved');
    });

    it('should handle string errors', () => {
      expect(extractTransactionError('String error')).toBe('String error');
    });

    it('should handle object errors with message', () => {
      const error = { message: 'Object error' };
      expect(extractTransactionError(error)).toContain('Object error');
    });
  });

  describe('extractDetailedError', () => {
    it('should extract error details with stack trace', () => {
      const error = new Error('Test error');
      error.stack = 'Stack trace here';

      const result = extractDetailedError(error);
      expect(result).toContain('Test error');
      expect(result).toContain('Stack trace here');
    });

    it('should handle errors with cause', () => {
      const error = new Error('Main error');
      error.cause = { nested: 'error' };

      const result = extractDetailedError(error);
      expect(result).toContain('Main error');
    });
  });

  describe('withRetry', () => {
    it('should succeed on first attempt', async () => {
      const fn = jest.fn().mockResolvedValue('success');
      const result = await withRetry(fn);

      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('should retry on failure', async () => {
      const fn = jest.fn()
        .mockRejectedValueOnce(new Error('fail'))
        .mockResolvedValueOnce('success');

      const result = await withRetry(fn, { maxAttempts: 2 });

      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should use exponential backoff', async () => {
      const fn = jest.fn().mockRejectedValue(new Error('fail'));
      const onRetry = jest.fn();

      try {
        await withRetry(fn, {
          maxAttempts: 3,
          delayMs: 100,
          exponentialBackoff: true,
          onRetry,
        });
      } catch {
        // Expected to fail
      }

      expect(onRetry).toHaveBeenCalledTimes(2);
    });

    it('should call onRetry callback', async () => {
      const fn = jest.fn().mockRejectedValue(new Error('fail'));
      const onRetry = jest.fn();

      try {
        await withRetry(fn, { maxAttempts: 2, onRetry });
      } catch {
        // Expected to fail
      }

      expect(onRetry).toHaveBeenCalled();
    });
  });

  describe('formatErrorMessage', () => {
    it('should format network errors', () => {
      const error = new Error('fetch failed');
      expect(formatErrorMessage(error)).toContain('Network error');
    });

    it('should format timeout errors', () => {
      const error = new Error('timeout');
      expect(formatErrorMessage(error)).toContain('timed out');
    });

    it('should return error message for regular errors', () => {
      const error = new Error('Regular error');
      expect(formatErrorMessage(error)).toBe('Regular error');
    });
  });

  describe('isTransactionSuccessful', () => {
    it('should return true for successful transaction', () => {
      const result = {
        effects: {
          status: { status: 'success' },
        },
        digest: '0x123',
      };

      expect(isTransactionSuccessful(result)).toBe(true);
    });

    it('should return false for failed transaction', () => {
      const result = {
        effects: {
          status: { status: 'failure', error: 'Error message' },
        },
      };

      expect(isTransactionSuccessful(result)).toBe(false);
    });

    it('should return false for null result', () => {
      expect(isTransactionSuccessful(null)).toBe(false);
    });
  });

  describe('extractTransactionResultError', () => {
    it('should extract error from failed transaction', () => {
      const result = {
        effects: {
          status: {
            status: 'failure',
            error: 'Transaction failed',
          },
        },
      };

      expect(extractTransactionResultError(result)).toBe('Transaction failed');
    });

    it('should return null for successful transaction', () => {
      const result = {
        effects: {
          status: { status: 'success' },
        },
      };

      expect(extractTransactionResultError(result)).toBeNull();
    });
  });

  describe('isRetriableLockError', () => {
    it('should identify retriable lock errors', () => {
      expect(isRetriableLockError(new Error('already locked'))).toBe(true);
      expect(isRetriableLockError(new Error('object already locked'))).toBe(true);
      expect(isRetriableLockError(new Error('locked by a different transaction'))).toBe(true);
    });

    it('should return false for non-lock errors', () => {
      expect(isRetriableLockError(new Error('other error'))).toBe(false);
      expect(isRetriableLockError(null)).toBe(false);
    });
  });
});





