'use client';

import React, { useEffect, useState, useTransition, useMemo } from 'react';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { createMenuItem, updateMenuItem, updateMenuItemAvailability, deleteMenuItem } from '@/actions/manage-menu';
import { createCategory, deleteCategory } from '@/actions/manage-categories';
import { Plus, UtensilsCrossed, Loader2, Trash2, Upload, Image as ImageIcon, X, FolderPlus, Folder } from 'lucide-react';
import Image from 'next/image';

interface MenuItem {
  id: string;
  name: string;
  price: number;
  description: string;
  image_url: string;
  is_veg: boolean;
  is_featured: boolean;
  is_available: boolean;
  category_id: string;
  calories?: number;
}

interface Category {
  id: string;
  name: string;
}

export default function MenuManagementPage() {
  const supabase = createClient();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // Form states
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  // Category management states
  const [showCategoryDialog, setShowCategoryDialog] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Filtering states
  const [activeCategoryId, setActiveCategoryId] = useState<string>('ALL');

  useEffect(() => {
    async function fetchData() {
      const [itemsRes, catRes] = await Promise.all([
        supabase
          .from('menu_items')
          .select('id, name, price, description, image_url, is_veg, is_featured, is_available, category_id')
          .order('name', { ascending: true }),
        supabase
          .from('categories')
          .select('id, name')
          .order('name', { ascending: true }),
      ]);
      if (itemsRes.data) setItems(itemsRes.data as MenuItem[]);
      if (catRes.data) setCategories(catRes.data as Category[]);
      setLoading(false);
    }
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileUpload = async (file: File) => {
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type)) {
      alert('Invalid file format. Please upload JPG, JPEG, or PNG images only.');
      return;
    }

    setUploading(true);
    setFormError(null);

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2, 15)}.${fileExt}`;
      const filePath = `items/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('menu-images')
        .upload(filePath, file);

      if (uploadError) {
        setFormError(`Image upload failed: ${uploadError.message}`);
      } else {
        const { data: { publicUrl } } = supabase.storage
          .from('menu-images')
          .getPublicUrl(filePath);
        setUploadedUrl(publicUrl);
      }
    } catch {
      setFormError('Failed to upload image. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await handleFileUpload(e.target.files[0]);
    }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(false);

    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const price = Number(formData.get('price'));
    const categoryId = formData.get('categoryId') as string;
    const isVeg = formData.get('isVeg') === 'on';
    const isFeatured = formData.get('isFeatured') === 'on';
    const description = formData.get('description') as string;
    const calories = formData.get('calories') ? Number(formData.get('calories')) : undefined;

    let res;
    if (editingItem) {
      // Update existing item
      res = await updateMenuItem(editingItem.id, {
        name,
        price,
        categoryId,
        isVeg,
        isFeatured,
        description,
        imageUrl: uploadedUrl || undefined,
        calories,
      });
    } else {
      // Create new item
      res = await createMenuItem({
        name,
        price,
        categoryId,
        isVeg,
        isFeatured,
        description,
        imageUrl: uploadedUrl || undefined,
        calories,
      });
    }

    if (res.error) {
      setFormError(res.error);
    } else {
      setFormSuccess(true);
      setUploadedUrl('');
      setEditingItem(null);
      
      // Reset toggle button states
      const vegBtn = document.getElementById('isVegBtn');
      const featuredBtn = document.getElementById('isFeaturedBtn');
      if (vegBtn) vegBtn.setAttribute('data-active', 'false');
      if (featuredBtn) featuredBtn.setAttribute('data-active', 'false');
      
      const { data } = await supabase
        .from('menu_items')
        .select('id, name, price, description, image_url, is_veg, is_available, is_featured, category_id')
        .order('name', { ascending: true });
      if (data) setItems(data as MenuItem[]);
      (e.target as HTMLFormElement).reset();
    }
  };

  const handleCardClick = (item: MenuItem) => {
    setEditingItem(item);
    setUploadedUrl(item.image_url || '');
    setFormError(null);
    setFormSuccess(false);
    
    // Populate form fields
    setTimeout(() => {
      (document.getElementById('name') as HTMLInputElement).value = item.name;
      (document.getElementById('price') as HTMLInputElement).value = String(item.price);
      (document.getElementById('categoryId') as HTMLSelectElement).value = item.category_id;
      (document.getElementById('description') as HTMLInputElement).value = item.description || '';
      (document.getElementById('calories') as HTMLInputElement).value = String(item.calories || '');
      
      // Set checkbox states and button visuals
      const vegCheckbox = document.getElementById('isVeg') as HTMLInputElement;
      const vegBtn = document.getElementById('isVegBtn');
      vegCheckbox.checked = item.is_veg;
      if (vegBtn) vegBtn.setAttribute('data-active', String(item.is_veg));
      
      const featuredCheckbox = document.getElementById('isFeatured') as HTMLInputElement;
      const featuredBtn = document.getElementById('isFeaturedBtn');
      featuredCheckbox.checked = item.is_featured;
      if (featuredBtn) featuredBtn.setAttribute('data-active', String(item.is_featured));
    }, 0);
    
    // Scroll to form smoothly
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingItem(null);
    setUploadedUrl('');
    setFormError(null);
    setFormSuccess(false);
    
    // Reset form
    const form = document.querySelector('form') as HTMLFormElement;
    if (form) form.reset();
    
    // Reset toggle button states
    const vegBtn = document.getElementById('isVegBtn');
    const featuredBtn = document.getElementById('isFeaturedBtn');
    if (vegBtn) vegBtn.setAttribute('data-active', 'false');
    if (featuredBtn) featuredBtn.setAttribute('data-active', 'false');
  };

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) {
      setCategoryError('Category name is required');
      return;
    }

    const res = await createCategory({
      name: newCategoryName,
      description: '',
    });

    if (res.error) {
      setCategoryError(res.error);
    } else {
      setNewCategoryName('');
      setCategoryError(null);
      setShowCategoryDialog(false);
      
      // Refresh categories
      const { data } = await supabase
        .from('categories')
        .select('id, name')
        .order('name', { ascending: true });
      if (data) setCategories(data as Category[]);
    }
  };

  const handleDeleteCategory = async (categoryId: string, categoryName: string) => {
    if (!confirm(`Are you sure you want to delete the category "${categoryName}"?\n\n⚠️ All menu items in this category will also be deleted.`)) return;
    
    const res = await deleteCategory(categoryId);
    if (res.error) {
      alert(res.error);
    } else {
      // Refresh both categories and items
      const [categoriesRes, itemsRes] = await Promise.all([
        supabase
          .from('categories')
          .select('id, name')
          .order('name', { ascending: true }),
        supabase
          .from('menu_items')
          .select('id, name, price, description, image_url, is_veg, is_available, is_featured, category_id')
          .order('name', { ascending: true }),
      ]);
      
      if (categoriesRes.data) setCategories(categoriesRes.data as Category[]);
      if (itemsRes.data) setItems(itemsRes.data as MenuItem[]);
      
      // Reset active category if deleted
      if (activeCategoryId === categoryId) {
        setActiveCategoryId('ALL');
      }
    }
  };

  const handleToggle = async (itemId: string, currentVal: boolean) => {
    const newVal = !currentVal;
    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, is_available: newVal } : item))
    );

    const res = await updateMenuItemAvailability(itemId, newVal);
    if (res.error) {
      alert(res.error);
      setItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, is_available: currentVal } : item))
      );
    }
  };

  const handleDelete = async (itemId: string) => {
    if (!confirm('Are you sure you want to delete this menu item?')) return;
    const res = await deleteMenuItem(itemId);
    if (res.error) {
      alert(res.error);
    } else {
      setItems((prev) => prev.filter((item) => item.id !== itemId));
    }
  };

  // Counts and lists filter calculations
  const counts = useMemo(() => {
    const map: Record<string, number> = { ALL: items.length };
    categories.forEach(c => {
      map[c.id] = items.filter(item => item.category_id === c.id).length;
    });
    return map;
  }, [items, categories]);

  const filteredItems = useMemo(() => {
    if (activeCategoryId === 'ALL') return items;
    return items.filter(item => item.category_id === activeCategoryId);
  }, [items, activeCategoryId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-20">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8 font-sans bg-transparent min-h-screen">
      <div>
        <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
          Menu Inventory Catalog
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5 leading-none">
          Add menu items, edit pricing, and toggle item availabilities immediately.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Left Column: Create Menu Form + Category Management */}
        <div className="space-y-6">
          {/* Create Menu Item Form */}
          <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-2xl p-6 shadow-none">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 uppercase tracking-wider">
                {editingItem ? 'Edit Menu Item' : 'Create Menu Item'}
              </h2>
              {editingItem && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCancelEdit}
                  className="text-xs h-7 px-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  Cancel Edit
                </Button>
              )}
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs border border-red-200/50 dark:border-red-900/30">
                {formError}
              </div>
            )}
            {formSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs border border-emerald-200/50 dark:border-emerald-900/30">
                Menu item created successfully!
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Dish Name</Label>
              <Input id="name" name="name" type="text" placeholder="E.g. Paneer Butter Masala" required className="rounded-xl border-zinc-200 dark:border-zinc-800" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="price" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Price (₹)</Label>
              <Input id="price" name="price" type="number" placeholder="E.g. 299" required className="rounded-xl border-zinc-200 dark:border-zinc-800" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="categoryId" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Category</Label>
              <select
                id="categoryId"
                name="categoryId"
                required
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-sm focus-visible:ring-1 focus-visible:ring-zinc-950"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Description</Label>
              <Input id="description" name="description" type="text" placeholder="E.g. Mild sweet rich paneer..." className="rounded-xl border-zinc-200 dark:border-zinc-800" />
            </div>

            {/* Drag & Drop / Device Upload zone */}
            <div className="space-y-2.5">
              <Label className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Dish Image</Label>
              {uploadedUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 h-44 flex items-center justify-center">
                  <Image src={uploadedUrl} alt="Preview" unoptimized width={300} height={200} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setUploadedUrl('')}
                    className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-1 hover:bg-black transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  className="border-2 border-dashed border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl p-5 text-center cursor-pointer transition-colors relative h-36 flex flex-col justify-center items-center"
                >
                  <input
                    type="file"
                    id="imageFile"
                    accept=".jpg,.jpeg,.png"
                    onChange={handleFileSelect}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    disabled={uploading}
                  />
                  {uploading ? (
                    <div className="flex flex-col items-center gap-1">
                      <Loader2 className="w-6 h-6 animate-spin text-zinc-400" />
                      <span className="text-[10px] text-zinc-500 font-semibold">Uploading image...</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5">
                      <Upload className="w-6 h-6 text-zinc-400" />
                      <span className="text-[10px] text-zinc-700 dark:text-zinc-300 font-bold">Drag &amp; drop or click to upload</span>
                      <span className="text-[9px] text-zinc-400 dark:text-zinc-500">Supports JPG, PNG, JPEG</span>
                    </div>
                  )}
                </div>
              )}
              <p className="text-[10px] text-zinc-400 dark:text-zinc-500 leading-normal flex items-start gap-1">
                <span>💡</span>
                <span><strong>Recommended:</strong> Use a landscape aspect ratio (such as 3:2, e.g. 600x400px) for the best visual presentation on catalog cards.</span>
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="calories" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Calories (Optional)</Label>
              <Input id="calories" name="calories" type="number" placeholder="E.g. 450" className="rounded-xl border-zinc-200 dark:border-zinc-800" />
            </div>

            {/* Toggle Buttons for Vegetarian and Featured */}
            <div className="space-y-3">
              <Label className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Options</Label>
              
              <div className="flex flex-col gap-2">
                {/* Vegetarian Toggle Button */}
                <button
                  type="button"
                  id="isVegBtn"
                  onClick={(e) => {
                    const btn = e.currentTarget;
                    const input = document.getElementById('isVeg') as HTMLInputElement;
                    input.checked = !input.checked;
                    btn.setAttribute('data-active', String(input.checked));
                  }}
                  data-active="false"
                  className="w-full px-4 py-2.5 rounded-xl border-2 text-xs font-bold transition-all data-[active=false]:border-zinc-200 data-[active=false]:bg-white data-[active=false]:text-zinc-600 data-[active=true]:border-emerald-500 data-[active=true]:bg-emerald-50 data-[active=true]:text-emerald-700 hover:border-emerald-300"
                >
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                    Vegetarian Dish
                  </span>
                </button>
                <input type="checkbox" id="isVeg" name="isVeg" className="hidden" />

                {/* Featured Toggle Button */}
                <button
                  type="button"
                  id="isFeaturedBtn"
                  onClick={(e) => {
                    const btn = e.currentTarget;
                    const input = document.getElementById('isFeatured') as HTMLInputElement;
                    input.checked = !input.checked;
                    btn.setAttribute('data-active', String(input.checked));
                  }}
                  data-active="false"
                  className="w-full px-4 py-2.5 rounded-xl border-2 text-xs font-bold transition-all data-[active=false]:border-zinc-200 data-[active=false]:bg-white data-[active=false]:text-zinc-600 data-[active=true]:border-amber-500 data-[active=true]:bg-amber-50 data-[active=true]:text-amber-700 hover:border-amber-300"
                >
                  <span className="flex items-center justify-center gap-2">
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                    Featured Item
                  </span>
                </button>
                <input type="checkbox" id="isFeatured" name="isFeatured" className="hidden" />
              </div>
            </div>

            <Button type="submit" className="w-full rounded-xl h-11 font-bold text-xs shadow-none">
              <Plus className="w-4 h-4 mr-2" />
              {editingItem ? 'Update Menu Item' : 'Create Menu Item'}
            </Button>
          </form>
        </Card>

        {/* Category Management Section */}
        <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-2xl p-6 shadow-none">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 uppercase tracking-wider flex items-center gap-2">
              <Folder className="w-4 h-4" />
              Manage Categories
            </h2>
            <Button
              type="button"
              size="sm"
              onClick={() => setShowCategoryDialog(!showCategoryDialog)}
              className="h-7 px-3 rounded-lg text-xs"
            >
              <FolderPlus className="w-3.5 h-3.5 mr-1.5" />
              Add
            </Button>
          </div>

          {/* Add Category Form */}
          {showCategoryDialog && (
            <div className="mb-4 p-3 bg-zinc-50 dark:bg-zinc-900 rounded-xl space-y-2.5">
              <Input
                placeholder="Category name (e.g., Appetizers, Beverages)"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreateCategory()}
                className="rounded-lg border-zinc-200 dark:border-zinc-800 text-sm"
              />
              {categoryError && (
                <p className="text-xs text-red-500">{categoryError}</p>
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleCreateCategory}
                  className="flex-1 h-8 text-xs rounded-lg"
                >
                  Create
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShowCategoryDialog(false);
                    setNewCategoryName('');
                    setCategoryError(null);
                  }}
                  className="h-8 text-xs rounded-lg"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {/* Category List with Fixed Height and Scroll */}
          <div className="max-h-[280px] overflow-y-auto pr-1 space-y-2 scrollbar-thin">
            {categories.length === 0 ? (
              <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center py-8">
                No categories yet. Add one to get started.
              </p>
            ) : (
              categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-200/50 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-zinc-400" />
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      {cat.name}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-bold">
                      ({counts[cat.id] || 0})
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => handleDeleteCategory(cat.id, cat.name)}
                    className="h-7 w-7 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))
            )}
          </div>

          {/* Warning Note */}
          <div className="mt-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-900/30">
            <p className="text-[10px] text-amber-700 dark:text-amber-400 leading-relaxed flex items-start gap-1.5">
              <span className="text-xs shrink-0">⚠️</span>
              <span><strong>Important:</strong> Deleting a category will automatically delete all menu items within it. This action cannot be undone.</span>
            </p>
          </div>
        </Card>
      </div>

        {/* Right Tabular Grid: Compact Card layout exactly like tables */}
        <div className="lg:col-span-2 space-y-4">
          
          {/* Category Filter Tabs */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 uppercase tracking-wider">
              Catalog Items ({filteredItems.length})
            </h2>
            <div className="flex items-center gap-1 bg-white dark:bg-zinc-950 border border-zinc-200/60 dark:border-zinc-800 rounded-xl p-1 shadow-none overflow-x-auto max-w-full">
              <button
                onClick={() => setActiveCategoryId('ALL')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all whitespace-nowrap ${
                  activeCategoryId === 'ALL'
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                }`}
              >
                All
                {counts.ALL > 0 && (
                  <span className="ml-1 text-[9px] opacity-70">({counts.ALL})</span>
                )}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveCategoryId(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all whitespace-nowrap ${
                    activeCategoryId === c.id
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                  }`}
                >
                  {c.name}
                  {counts[c.id] > 0 && (
                    <span className="ml-1 text-[9px] opacity-70">({counts[c.id]})</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="text-center py-20 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 text-zinc-400">
              <UtensilsCrossed className="w-12 h-12 stroke-[1.5] mx-auto mb-2 text-zinc-300" />
              <p className="text-sm font-medium">No dishes found in this category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {filteredItems.map((item) => (
                <Card 
                  key={item.id} 
                  onClick={() => handleCardClick(item)}
                  className={`border bg-white dark:bg-zinc-950 shadow-none rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer transition-all duration-200 hover:shadow-lg hover:shadow-zinc-900/5 hover:border-zinc-900 dark:hover:border-zinc-700 hover:-translate-y-0.5 ${
                    editingItem?.id === item.id 
                      ? 'border-zinc-900 dark:border-zinc-700 shadow-lg shadow-zinc-900/5' 
                      : 'border-zinc-200/50 dark:border-zinc-900'
                  }`}
                >
                  {/* Dish Image at the top if present */}
                  {item.image_url ? (
                    <div className="w-full h-44 relative bg-zinc-150 dark:bg-zinc-905 overflow-hidden">
                      <Image src={item.image_url} alt={item.name} unoptimized width={300} height={200} className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-full h-44 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center text-zinc-300">
                      <ImageIcon className="w-10 h-10 stroke-[1]" />
                    </div>
                  )}

                  <CardContent className="p-4 flex flex-col justify-between flex-1 space-y-3.5">
                    {/* Header */}
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-zinc-900 dark:text-zinc-50 text-sm line-clamp-1">{item.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Veg/Non-Veg Dot Indicator */}
                          <div className={`w-2.5 h-2.5 rounded-full ${item.is_veg ? 'bg-emerald-500' : 'bg-red-500'}`} title={item.is_veg ? 'Vegetarian' : 'Non-Vegetarian'} />
                          
                          {/* Featured Badge */}
                          {item.is_featured && (
                            <Badge className="bg-amber-500/10 text-amber-600 border border-amber-500/20 font-bold text-[8px] px-1.5 py-0 rounded-full shrink-0 flex items-center gap-0.5">
                              <svg className="w-2.5 h-2.5 fill-current" viewBox="0 0 24 24">
                                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                              </svg>
                              Featured
                            </Badge>
                          )}
                        </div>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-1 font-bold">
                        {categories.find((c) => c.id === item.category_id)?.name || 'Default Category'}
                      </p>
                      {item.description && (
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-450 mt-1.5 line-clamp-2 leading-tight">
                          {item.description}
                        </p>
                      )}
                    </div>

                    {/* Controls Row */}
                    <div className="flex justify-between items-center border-t border-zinc-100 dark:border-zinc-900 pt-3.5">
                      <span className="text-xs font-black text-zinc-900 dark:text-zinc-50">₹{item.price}</span>
                      
                      <div 
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[10px] text-zinc-400 font-bold">
                          {item.is_available ? 'Available' : 'Sold Out'}
                        </span>
                        <Switch
                          checked={item.is_available}
                          onCheckedChange={() => handleToggle(item.id, item.is_available)}
                        />
                      </div>
                    </div>

                    {/* Actions */}
                    <div 
                      className="flex justify-end border-t border-zinc-50 dark:border-zinc-900 pt-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(item.id)}
                        className="rounded-lg w-8 h-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
                        aria-label="Delete menu item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
