import { describe, it, expect, vi, beforeEach } from 'vitest';
import { processPayment } from '../process-payment';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';

// Mock the Supabase server client
vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(),
}));

describe('processPayment action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
  });

  describe('validation', () => {
    it('should reject invalid sessionId format', async () => {
      const result = await processPayment({
        sessionId: 'not-a-uuid',
        paymentMethod: 'CASH',
        amount: 100,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toContain('Invalid UUID');
    });

    it('should reject invalid payment method', async () => {
      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'BITCOIN',
        amount: 100,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should reject negative amount', async () => {
      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'CASH',
        amount: -50,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should reject zero amount', async () => {
      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'CASH',
        amount: 0,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });
  });

  describe('happy path', () => {
    it('should successfully process payment and close session', async () => {
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';
      const tableId = '660e8400-e29b-41d4-a716-446655440001';
      const restaurantId = '770e8400-e29b-41d4-a716-446655440002';
      const paymentId = '880e8400-e29b-41d4-a716-446655440003';

      // Mock session lookup
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({
          table_id: tableId,
          restaurant_id: restaurantId,
        })
      );

      // Mock payment insertion
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({
          id: paymentId,
        })
      );

      // Mock session update and table update (Promise.all)
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const result = await processPayment({
        sessionId,
        paymentMethod: 'CASH',
        amount: 150.50,
      });

      expect(result.success).toBe(true);
      expect(result.paymentId).toBe(paymentId);
      expect(result.error).toBeUndefined();

      // Verify session lookup
      expect(mockSupabase.mocks.from).toHaveBeenCalledWith('sessions');
      expect(mockSupabase.mocks.select).toHaveBeenCalledWith('table_id, restaurant_id');
      expect(mockSupabase.mocks.eq).toHaveBeenCalledWith('id', sessionId);

      // Verify payment insertion
      expect(mockSupabase.mocks.from).toHaveBeenCalledWith('payments');
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          restaurant_id: restaurantId,
          session_id: sessionId,
          total: 150.50,
          payment_method: 'CASH',
          status: 'SUCCESS',
        })
      );

      // Verify session and table updates
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'COMPLETED',
        })
      );
    });

    it('should handle CARD payment method', async () => {
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ table_id: 'table-1', restaurant_id: 'rest-1' }))
        .mockResolvedValueOnce(mockDbSuccess({ id: 'payment-1' }));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const result = await processPayment({
        sessionId,
        paymentMethod: 'CARD',
        amount: 250,
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          payment_method: 'CARD',
        })
      );
    });

    it('should handle UPI payment method', async () => {
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ table_id: 'table-1', restaurant_id: 'rest-1' }))
        .mockResolvedValueOnce(mockDbSuccess({ id: 'payment-1' }));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const result = await processPayment({
        sessionId,
        paymentMethod: 'UPI',
        amount: 300,
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          payment_method: 'UPI',
        })
      );
    });
  });

  describe('error handling', () => {
    it('should return error when session not found', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbError('Session not found')
      );

      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'CASH',
        amount: 100,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Dining session not found.');
    });

    it('should return error when payment insertion fails', async () => {
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ table_id: 'table-1', restaurant_id: 'rest-1' }))
        .mockResolvedValueOnce(mockDbError('Payment insertion failed'));

      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'CASH',
        amount: 100,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to process payment. Please try again.');
      expect(result.error).not.toContain('Payment insertion failed'); // Sanitized error
    });

    it('should return error when session update fails', async () => {
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ table_id: 'table-1', restaurant_id: 'rest-1' }))
        .mockResolvedValueOnce(mockDbSuccess({ id: 'payment-1' }));
      
      // First update (session) fails
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbError('Session update failed'));

      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'CASH',
        amount: 100,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to complete payment process. Please try again.');
    });

    it('should return error when table update fails', async () => {
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ table_id: 'table-1', restaurant_id: 'rest-1' }))
        .mockResolvedValueOnce(mockDbSuccess({ id: 'payment-1' }));
      
      // First update (session) succeeds, second (table) fails
      mockSupabase.mocks.update
        .mockResolvedValueOnce(mockDbSuccess({}))
        .mockResolvedValueOnce(mockDbError('Table update failed'));

      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'CASH',
        amount: 100,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to complete payment process. Please try again.');
    });

    it('should handle unexpected errors gracefully', async () => {
      mockSupabase.mocks.single.mockRejectedValueOnce(
        new Error('Network error')
      );

      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'CASH',
        amount: 100,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('An unexpected database error occurred.');
    });
  });

  describe('edge cases', () => {
    it('should handle missing payload gracefully', async () => {
      const result = await processPayment(undefined);

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should handle null payload', async () => {
      const result = await processPayment(null);

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should handle partial payload', async () => {
      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        // Missing paymentMethod and amount
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should handle very large amounts', async () => {
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ table_id: 'table-1', restaurant_id: 'rest-1' }))
        .mockResolvedValueOnce(mockDbSuccess({ id: 'payment-1' }));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const result = await processPayment({
        sessionId: '550e8400-e29b-41d4-a716-446655440000',
        paymentMethod: 'CASH',
        amount: 999999.99,
      });

      expect(result.success).toBe(true);
    });
  });
});
