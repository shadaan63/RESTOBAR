import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requestBill } from '../request-bill';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }));

describe('requestBill action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
  });

  describe('happy path', () => {
    it('should successfully request bill', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      const result = await requestBill('session-123');

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith({ status: 'PAYMENT_PENDING' });
      expect(mockSupabase.mocks.eq).toHaveBeenCalledWith('id', 'session-123');
    });

    it('should update session status to PAYMENT_PENDING', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      await requestBill('session-456');

      expect(mockSupabase.mocks.from).toHaveBeenCalledWith('sessions');
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith({ status: 'PAYMENT_PENDING' });
    });
  });

  describe('error handling', () => {
    it('should return error when session update fails', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(
        mockDbError('Session not found')
      );

      const result = await requestBill('invalid-session');

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to request bill. Please call waiter.');
    });

    it('should handle unexpected errors', async () => {
      mockSupabase.mocks.update.mockRejectedValueOnce(
        new Error('Network error')
      );

      const result = await requestBill('session-123');

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('An unexpected error occurred.');
    });
  });

  describe('edge cases', () => {
    it('should handle empty session ID', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbError('Invalid ID'));

      const result = await requestBill('');

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to request bill. Please call waiter.');
    });

    it('should handle malformed session ID', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbError('Invalid UUID'));

      const result = await requestBill('not-a-uuid');

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to request bill. Please call waiter.');
    });
  });
});
