import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateOrderStatus } from '../update-order-status';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';

vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(),
}));

describe('updateOrderStatus action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
  });

  describe('validation', () => {
    it('should reject invalid order ID format', async () => {
      const result = await updateOrderStatus('not-a-uuid', 'ACCEPTED');

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Invalid order ID or status value.');
    });

    it('should reject invalid status', async () => {
      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'INVALID_STATUS'
      );

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Invalid order ID or status value.');
    });

    it('should accept all valid status values', async () => {
      const validStatuses = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'];
      const orderId = '550e8400-e29b-41d4-a716-446655440000';

      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      for (const status of validStatuses) {
        const result = await updateOrderStatus(orderId, status);
        expect(result.success).toBe(true);
      }
    });
  });

  describe('happy path', () => {
    it('should successfully update order status', async () => {
      const orderId = '550e8400-e29b-41d4-a716-446655440000';
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      const result = await updateOrderStatus(orderId, 'ACCEPTED');

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
      
      expect(mockSupabase.mocks.from).toHaveBeenCalledWith('orders');
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith({ status: 'ACCEPTED' });
      expect(mockSupabase.mocks.eq).toHaveBeenCalledWith('id', orderId);
    });

    it('should update to PREPARING status', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'PREPARING'
      );

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith({ status: 'PREPARING' });
    });

    it('should update to READY status', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'READY'
      );

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith({ status: 'READY' });
    });

    it('should update to SERVED status', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'SERVED'
      );

      expect(result.success).toBe(true);
    });

    it('should update to CANCELLED status', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'CANCELLED'
      );

      expect(result.success).toBe(true);
    });
  });

  describe('error handling', () => {
    it('should return error when database update fails', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(
        mockDbError('Database constraint violation')
      );

      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'ACCEPTED'
      );

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to update order status. Please try again.');
      expect(result.error).not.toContain('Database constraint violation'); // Sanitized
    });

    it('should handle unexpected errors gracefully', async () => {
      mockSupabase.mocks.update.mockRejectedValueOnce(
        new Error('Network error')
      );

      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'ACCEPTED'
      );

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('An unexpected error occurred.');
    });
  });

  describe('edge cases', () => {
    it('should handle empty order ID', async () => {
      const result = await updateOrderStatus('', 'ACCEPTED');

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Invalid order ID or status value.');
    });

    it('should handle null-like values', async () => {
      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        null as any
      );

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Invalid order ID or status value.');
    });

    it('should handle case-sensitive status values', async () => {
      // Should reject lowercase
      const result = await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'accepted'
      );

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Invalid order ID or status value.');
    });
  });

  describe('safety boundary', () => {
    it('should only modify orders table, never tables or sessions', async () => {
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      await updateOrderStatus(
        '550e8400-e29b-41d4-a716-446655440000',
        'SERVED'
      );

      // Verify ONLY orders table was accessed
      expect(mockSupabase.mocks.from).toHaveBeenCalledWith('orders');
      expect(mockSupabase.mocks.from).toHaveBeenCalledTimes(1);
      
      // Verify no calls to restaurant_tables or sessions
      expect(mockSupabase.mocks.from).not.toHaveBeenCalledWith('restaurant_tables');
      expect(mockSupabase.mocks.from).not.toHaveBeenCalledWith('sessions');
    });
  });
});
