import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createMenuItem, updateMenuItemAvailability, deleteMenuItem } from '../manage-menu';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';
import { requireRole } from '@/lib/auth-guard';
import { revalidateTag } from 'next/cache';

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/auth-guard', () => ({ requireRole: vi.fn() }));
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

describe('manage-menu actions', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;
  let mockRequireRole: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
    mockRequireRole = vi.mocked(requireRole);
  });

  describe('createMenuItem', () => {
    describe('authorization', () => {
      it('should reject unauthorized users', async () => {
        mockRequireRole.mockResolvedValueOnce({ authorized: false, error: 'Insufficient permissions.' });
        const result = await createMenuItem({ name: 'Pizza', price: 15.99, categoryId: 'cat-1', isVeg: true });
        expect(result.error).toBe('Insufficient permissions.');
      });
    });

    describe('validation', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({ authorized: true, role: 'ADMIN' });
      });

      it('should reject negative price', async () => {
        const result = await createMenuItem({ name: 'Pizza', price: -10, categoryId: 'cat-1', isVeg: true });
        expect(result.error).toContain('greater than 0');
      });

      it('should reject zero price', async () => {
        const result = await createMenuItem({ name: 'Pizza', price: 0, categoryId: 'cat-1', isVeg: true });
        expect(result.error).toContain('greater than 0');
      });

      it('should reject invalid category UUID', async () => {
        const result = await createMenuItem({ name: 'Pizza', price: 15.99, categoryId: 'invalid', isVeg: true });
        expect(result.error).toContain('Invalid UUID');
      });
    });

    describe('happy path', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({ authorized: true, role: 'ADMIN' });
        mockSupabase.mocks.single.mockResolvedValue(mockDbSuccess({ id: 'rest-1' }));
        mockSupabase.mocks.insert.mockResolvedValue(mockDbSuccess({}));
      });

      it('should successfully create menu item', async () => {
        const result = await createMenuItem({
          name: 'Margherita Pizza',
          description: 'Classic pizza',
          price: 15.99,
          categoryId: '550e8400-e29b-41d4-a716-446655440000',
          isVeg: true,
          isFeatured: false,
        });
        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
          expect.objectContaining({ name: 'Margherita Pizza', price: 15.99, is_veg: true })
        );
      });
    });
  });

  describe('updateMenuItemAvailability', () => {
    describe('authorization', () => {
      it('should reject unauthorized users', async () => {
        mockRequireRole.mockResolvedValueOnce({ authorized: false, error: 'Insufficient permissions.' });
        const result = await updateMenuItemAvailability('item-123', false);
        expect(result.error).toBe('Insufficient permissions.');
      });
    });

    describe('happy path', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({ authorized: true, role: 'ADMIN' });
        mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));
      });

      it('should successfully update availability to false', async () => {
        const result = await updateMenuItemAvailability('item-123', false);
        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.update).toHaveBeenCalledWith({ is_available: false });
      });

      it('should successfully update availability to true', async () => {
        const result = await updateMenuItemAvailability('item-123', true);
        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.update).toHaveBeenCalledWith({ is_available: true });
      });
    });
  });

  describe('deleteMenuItem', () => {
    describe('authorization', () => {
      it('should reject unauthorized users', async () => {
        mockRequireRole.mockResolvedValueOnce({ authorized: false, error: 'Insufficient permissions.' });
        const result = await deleteMenuItem('item-123');
        expect(result.error).toBe('Insufficient permissions.');
      });
    });

    describe('happy path', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({ authorized: true, role: 'ADMIN' });
        mockSupabase.mocks.delete.mockResolvedValue(mockDbSuccess({}));
      });

      it('should successfully delete menu item', async () => {
        const result = await deleteMenuItem('item-123');
        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.delete).toHaveBeenCalled();
      });
    });
  });
});
