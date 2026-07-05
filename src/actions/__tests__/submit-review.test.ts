import { describe, it, expect, vi, beforeEach } from 'vitest';
import { submitReview } from '../submit-review';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';

vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(),
}));

describe('submitReview action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
  });

  describe('validation', () => {
    it('should reject rating less than 1', async () => {
      const result = await submitReview('session-123', 0);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Rating must be between 1 and 5');
    });

    it('should reject rating greater than 5', async () => {
      const result = await submitReview('session-123', 6);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Rating must be between 1 and 5');
    });

    it('should reject non-integer rating', async () => {
      const result = await submitReview('session-123', 3.5);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Rating must be between 1 and 5');
    });

    it('should accept valid ratings 1-5', async () => {
      mockSupabase.mocks.single.mockResolvedValue(
        mockDbSuccess({ reviewed_at: null })
      );
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      for (let rating = 1; rating <= 5; rating++) {
        const result = await submitReview('session-123', rating);
        expect(result.success).toBe(true);
      }
    });
  });

  describe('spam prevention', () => {
    it('should reject duplicate review submission', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ reviewed_at: '2026-07-05T10:30:00Z' })
      );

      const result = await submitReview('session-123', 5);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('You have already submitted a review for this session.');
      
      // Should not call RPC if already reviewed
      expect(mockSupabase.mocks.rpc).not.toHaveBeenCalled();
    });

    it('should allow review if not previously submitted', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ reviewed_at: null })
      );
      mockSupabase.mocks.rpc.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      const result = await submitReview('session-123', 4);

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('increment_review', { star: 4 });
    });
  });

  describe('happy path', () => {
    beforeEach(() => {
      mockSupabase.mocks.single.mockResolvedValue(
        mockDbSuccess({ reviewed_at: null })
      );
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));
    });

    it('should successfully submit 5-star review', async () => {
      const result = await submitReview('session-123', 5);

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
      
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('increment_review', { star: 5 });
    });

    it('should successfully submit 1-star review', async () => {
      const result = await submitReview('session-123', 1);

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('increment_review', { star: 1 });
    });

    it('should successfully submit 3-star review', async () => {
      const result = await submitReview('session-123', 3);

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('increment_review', { star: 3 });
    });

    it('should mark session as reviewed after submission', async () => {
      const sessionId = 'session-456';
      
      await submitReview(sessionId, 4);

      expect(mockSupabase.mocks.update).toHaveBeenCalledWith(
        expect.objectContaining({
          reviewed_at: expect.any(String),
        })
      );
      expect(mockSupabase.mocks.eq).toHaveBeenCalledWith('id', sessionId);
    });

    it('should set reviewed_at timestamp', async () => {
      const beforeTime = new Date().toISOString();
      
      await submitReview('session-123', 5);
      
      const afterTime = new Date().toISOString();

      const updateCall = mockSupabase.mocks.update.mock.calls[0][0];
      const reviewedAt = updateCall.reviewed_at;
      
      expect(reviewedAt).toBeDefined();
      expect(reviewedAt >= beforeTime).toBe(true);
      expect(reviewedAt <= afterTime).toBe(true);
    });
  });

  describe('error handling', () => {
    it('should return error when session lookup fails', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbError('Session not found')
      );

      const result = await submitReview('invalid-session', 5);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to verify session. Please try again.');
      expect(result.error).not.toContain('Session not found'); // Sanitized
    });

    it('should return error when RPC call fails', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ reviewed_at: null })
      );
      mockSupabase.mocks.rpc.mockResolvedValueOnce(
        mockDbError('RPC failed')
      );

      const result = await submitReview('session-123', 5);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to submit review. Please try again.');
    });

    it('should succeed even if session update fails (review already counted)', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ reviewed_at: null })
      );
      mockSupabase.mocks.rpc.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.update.mockResolvedValueOnce(
        mockDbError('Update failed')
      );

      const result = await submitReview('session-123', 5);

      // Should still succeed because review was counted
      expect(result.success).toBe(true);
    });

    it('should handle unexpected errors gracefully', async () => {
      mockSupabase.mocks.single.mockRejectedValueOnce(
        new Error('Network error')
      );

      const result = await submitReview('session-123', 5);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('An unexpected error occurred. Please try again.');
    });
  });

  describe('edge cases', () => {
    it('should handle negative rating', async () => {
      const result = await submitReview('session-123', -1);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Rating must be between 1 and 5');
    });

    it('should handle very large rating', async () => {
      const result = await submitReview('session-123', 100);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Rating must be between 1 and 5');
    });

    it('should handle NaN rating', async () => {
      const result = await submitReview('session-123', NaN);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Rating must be between 1 and 5');
    });

    it('should handle string rating', async () => {
      const result = await submitReview('session-123', '5' as any);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Rating must be between 1 and 5');
    });

    it('should handle empty session ID', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbError('Invalid session')
      );

      const result = await submitReview('', 5);

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to verify session. Please try again.');
    });
  });

  describe('RPC integration', () => {
    it('should call increment_review RPC with correct parameters', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ reviewed_at: null })
      );
      mockSupabase.mocks.rpc.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      await submitReview('session-123', 4);

      expect(mockSupabase.mocks.rpc).toHaveBeenCalledTimes(1);
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('increment_review', { star: 4 });
    });

    it('should verify RPC is called before marking session', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ reviewed_at: null })
      );
      mockSupabase.mocks.rpc.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      await submitReview('session-123', 5);

      // RPC should be called before update
      const rpcCallOrder = mockSupabase.mocks.rpc.mock.invocationCallOrder[0];
      const updateCallOrder = mockSupabase.mocks.update.mock.invocationCallOrder[0];
      
      expect(rpcCallOrder).toBeLessThan(updateCallOrder);
    });
  });
});
