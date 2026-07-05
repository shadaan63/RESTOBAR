import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createTable, deleteTable, updateTableStatus, deleteActiveSession } from '../manage-tables';
import { createMockSupabaseClient, mockDbSuccess, mockDbError, mockAuthUser, mockStaffData } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';
import { requireRole } from '@/lib/auth-guard';

// Mock dependencies
vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(),
}));

vi.mock('@/lib/auth-guard', () => ({
  requireRole: vi.fn(),
}));

describe('manage-tables actions', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;
  let mockRequireRole: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
    mockRequireRole = vi.mocked(requireRole);
  });

  describe('createTable', () => {
    describe('authorization', () => {
      it('should reject non-admin/non-manager users', async () => {
        mockRequireRole.mockResolvedValueOnce({
          authorized: false,
          error: 'Insufficient permissions. This action requires one of the following roles: ADMIN, MANAGER.',
        });

        const result = await createTable({
          tableNumber: 5,
          capacity: 4,
        });

        expect(result.success).toBeUndefined();
        expect(result.error).toContain('Insufficient permissions');
      });

      it('should allow ADMIN users', async () => {
        mockRequireRole.mockResolvedValueOnce({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });

        mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ id: 'table-456', qr_token: 'abcd1234' })
        );

        const result = await createTable({
          tableNumber: 5,
          capacity: 4,
        });

        expect(result.success).toBe(true);
        expect(mockRequireRole).toHaveBeenCalledWith('ADMIN', 'MANAGER');
      });

      it('should allow MANAGER users', async () => {
        mockRequireRole.mockResolvedValueOnce({
          authorized: true,
          role: 'MANAGER',
          userId: 'user-123',
          staffId: 'staff-123',
        });

        mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ id: 'table-456', qr_token: 'abcd1234' })
        );

        const result = await createTable({
          tableNumber: 5,
          capacity: 4,
        });

        expect(result.success).toBe(true);
      });
    });

    describe('validation', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });
      });

      it('should reject invalid table number', async () => {
        const result = await createTable({
          tableNumber: -1,
          capacity: 4,
        });

        expect(result.success).toBeUndefined();
        expect(result.error).toBe('Invalid table number or capacity.');
      });

      it('should reject invalid capacity', async () => {
        const result = await createTable({
          tableNumber: 5,
          capacity: 0,
        });

        expect(result.success).toBeUndefined();
        expect(result.error).toBe('Invalid table number or capacity.');
      });

      it('should reject duplicate table number', async () => {
        mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(
          mockDbSuccess({ id: 'existing-table-123' })
        );

        const result = await createTable({
          tableNumber: 5,
          capacity: 4,
        });

        expect(result.success).toBeUndefined();
        expect(result.error).toBe('Table 5 already exists.');
      });
    });

    describe('happy path', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });
      });

      it('should successfully create table with valid data', async () => {
        const tableId = 'table-456';
        const qrToken = 'abcd1234567890ef';

        mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ id: tableId, qr_token: qrToken })
        );

        const result = await createTable({
          tableNumber: 5,
          capacity: 4,
        });

        expect(result.success).toBe(true);
        expect(result.tableId).toBe(tableId);
        expect(result.qrToken).toBe(qrToken);
        expect(result.error).toBeUndefined();
      });

      it('should generate cryptographic QR token', async () => {
        mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ id: 'table-456', qr_token: 'crypto-token' })
        );

        await createTable({
          tableNumber: 5,
          capacity: 4,
        });

        // Verify insert was called with qr_token field
        expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
          expect.objectContaining({
            qr_token: expect.any(String),
            status: 'FREE',
          })
        );
      });
    });

    describe('error handling', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });
      });

      it('should return error when database insertion fails', async () => {
        mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbError('DB constraint violation')
        );

        const result = await createTable({
          tableNumber: 5,
          capacity: 4,
        });

        expect(result.success).toBeUndefined();
        expect(result.error).toBe('Failed to create table. Please try again.');
        expect(result.error).not.toContain('DB constraint violation'); // Sanitized
      });

      it('should handle unexpected errors gracefully', async () => {
        mockRequireRole.mockRejectedValueOnce(new Error('Network error'));

        const result = await createTable({
          tableNumber: 5,
          capacity: 4,
        });

        expect(result.success).toBeUndefined();
        expect(result.error).toBe('An unexpected error occurred.');
      });
    });
  });

  describe('deleteTable', () => {
    describe('authorization', () => {
      it('should reject non-admin/non-manager users', async () => {
        mockRequireRole.mockResolvedValueOnce({
          authorized: false,
          error: 'Insufficient permissions.',
        });

        const result = await deleteTable('table-123');

        expect(result.success).toBeUndefined();
        expect(result.error).toBe('Insufficient permissions.');
      });

      it('should allow ADMIN and MANAGER users', async () => {
        mockRequireRole.mockResolvedValueOnce({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });

        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ status: 'FREE' })
        );
        mockSupabase.mocks.delete.mockResolvedValueOnce(mockDbSuccess({}));

        const result = await deleteTable('table-123');

        expect(result.success).toBe(true);
      });
    });

    describe('business logic', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });
      });

      it('should prevent deletion of occupied table', async () => {
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ status: 'OCCUPIED' })
        );

        const result = await deleteTable('table-123');

        expect(result.success).toBeUndefined();
        expect(result.error).toContain('Cannot delete an occupied table');
        expect(mockSupabase.mocks.delete).not.toHaveBeenCalled();
      });

      it('should allow deletion of FREE table', async () => {
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ status: 'FREE' })
        );
        mockSupabase.mocks.delete.mockResolvedValueOnce(mockDbSuccess({}));

        const result = await deleteTable('table-123');

        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.delete).toHaveBeenCalled();
      });

      it('should allow deletion of MAINTENANCE table', async () => {
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ status: 'MAINTENANCE' })
        );
        mockSupabase.mocks.delete.mockResolvedValueOnce(mockDbSuccess({}));

        const result = await deleteTable('table-123');

        expect(result.success).toBe(true);
      });
    });

    describe('error handling', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });
      });

      it('should return error when deletion fails', async () => {
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ status: 'FREE' })
        );
        mockSupabase.mocks.delete.mockResolvedValueOnce(
          mockDbError('Foreign key constraint')
        );

        const result = await deleteTable('table-123');

        expect(result.success).toBeUndefined();
        expect(result.error).toBe('Failed to delete table. Please try again.');
      });

      it('should handle unexpected errors gracefully', async () => {
        mockSupabase.mocks.single.mockRejectedValueOnce(
          new Error('Network error')
        );

        const result = await deleteTable('table-123');

        expect(result.success).toBeUndefined();
        expect(result.error).toBe('An unexpected error occurred.');
      });
    });
  });

  describe('deleteActiveSession', () => {
    describe('authorization', () => {
      it('should reject non-ADMIN users', async () => {
        mockRequireRole.mockResolvedValueOnce({
          authorized: false,
          error: 'Insufficient permissions. This action requires one of the following roles: ADMIN.',
        });

        const result = await deleteActiveSession('table-123');

        expect(result.success).toBeUndefined();
        expect(result.error).toContain('Insufficient permissions');
        expect(mockRequireRole).toHaveBeenCalledWith('ADMIN');
      });

      it('should allow ADMIN users only', async () => {
        mockRequireRole.mockResolvedValueOnce({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });

        mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
        mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

        const result = await deleteActiveSession('table-123');

        expect(result.success).toBe(true);
      });
    });

    describe('happy path', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({
          authorized: true,
          role: 'ADMIN',
          userId: 'user-123',
          staffId: 'staff-123',
        });
      });

      it('should free table when no active session exists', async () => {
        mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
        mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

        const result = await deleteActiveSession('table-123');

        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.update).toHaveBeenCalledWith({
          status: 'FREE',
          occupied_since: null,
        });
      });
    });
  });
});
