'use client';

import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
} from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { FoodCard, type FoodItem } from '@/components/shared/food-card';
import { CartSheet } from '@/components/customer/cart-sheet';
import { useCartStore } from '@/stores/useCartStore';
import {
  Coffee,
  ClipboardList,
  Search,
  X,
  ShoppingCart,
  UtensilsCrossed,
  ChevronDown,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ─────────────────────────────────────────────────────────── */
/* Types                                                        */
/* ─────────────────────────────────────────────────────────── */

interface Category {
  id: string;
  name: string;
  display_order: number;
}

interface Restaurant {
  name: string;
  banner_url?: string | null;
}

interface MenuCatalogProps {
  restaurant: Restaurant;
  categories: Category[];
  menuItems: FoodItem[];
  tableNumber: string;
  tableToken: string;
}

/* ─────────────────────────────────────────────────────────── */
/* Constants                                                    */
/* ─────────────────────────────────────────────────────────── */

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Fallback hero image shown when no banner_url is set in the DB.
 * Restaurant interior photo saved at: public/background1.png
 */
const FALLBACK_HERO = '/background1.png';

/* ─────────────────────────────────────────────────────────── */
/* Component                                                    */
/* ─────────────────────────────────────────────────────────── */

export function MenuCatalog({
  restaurant,
  categories,
  menuItems,
  tableNumber,
  tableToken,
}: MenuCatalogProps) {
  const { items, updateQuantity, addItem } = useCartStore();

  /* ── State ── */
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isScrolledPastHero, setIsScrolledPastHero] = useState(false);

  /* ── Refs ── */
  const scrollContainerRef = useRef<HTMLDivElement>(null); // CSS snap root
  const heroRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stickySearchRef = useRef<HTMLInputElement>(null);

  /* ── Derived values ── */

  // O(1) cart quantity lookup
  const cartQuantities = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    items.forEach((item) => {
      map[item.id] = item.quantity;
    });
    return map;
  }, [items]);

  const totalCartItems = useMemo(
    () => items.reduce((s, i) => s + i.quantity, 0),
    [items],
  );

  // Filtered menu items — driven by debounced query + category
  const filteredItems = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return menuItems.filter((item) => {
      const matchesCat =
        selectedCategoryId === 'all' || item.category_id === selectedCategoryId;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false);
      return matchesCat && matchesSearch;
    });
  }, [menuItems, selectedCategoryId, searchQuery]);

  /* ── Handlers ── */

  const handleSearchChange = useCallback((value: string) => {
    setSearchInput(value);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setSearchQuery(value);
    }, SEARCH_DEBOUNCE_MS);
  }, []);

  const clearSearch = useCallback(() => {
    handleSearchChange('');
    setIsSearchOpen(false);
  }, [handleSearchChange]);

  const handleQuantityChange = useCallback(
    (item: FoodItem, quantity: number) => {
      if (quantity === 1 && !cartQuantities[item.id]) {
        addItem({
          id: item.id,
          name: item.name,
          price: item.price,
          imageUrl: item.imageUrl,
        });
      } else {
        updateQuantity(item.id, quantity);
      }
    },
    [cartQuantities, addItem, updateQuantity],
  );

  /* ── Hero visibility via IntersectionObserver ──
     Replaces the old window.scroll listener entirely.
     Observes the hero section within the scroll container div
     so it works even though window never scrolls.             */
  useEffect(() => {
    const hero = heroRef.current;
    const container = scrollContainerRef.current;
    if (!hero || !container) return;

    const observer = new IntersectionObserver(
      ([entry]) => setIsScrolledPastHero(!entry.isIntersecting),
      {
        root: container,   // observe within our snap container, not window
        threshold: 0.1,    // hero is "gone" once less than 10% is visible
      },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  /* Focus sticky search when opened */
  useEffect(() => {
    if (isSearchOpen) {
      requestAnimationFrame(() => stickySearchRef.current?.focus());
    }
  }, [isSearchOpen]);

  /* ─────────────────────── RENDER ─────────────────────── */

  /*
   * SCROLL ARCHITECTURE
   * ─────────────────────────────────────────────────────
   * The outer div is the scroll container (overflow-y-auto, h-screen).
   * CSS scroll-snap-type: y proximity is set on it — this is GPU-
   * composited, no JS involved, zero fighting with trackpad momentum.
   *
   * proximity (not mandatory): snapping only fires when a scroll
   * gesture ends within ~50vh of a snap point, so:
   *   ① At hero  → scroll down past midpoint  → snaps to menu top ✓
   *   ② At menu  → scroll up past midpoint    → snaps to hero      ✓
   *   ③ Deep in menu (scroll > 1.5× vh)       → free scroll        ✓
   *
   * position:fixed (mobile nav, cart) is still relative to viewport ✓
   * position:sticky (sticky header)  works within the scroll container ✓
   */
  
  // Use the new restaurant interior background image
  const bannerSrc = '/background1.png';

  return (
    <div
      ref={scrollContainerRef}
      className="relative h-screen overflow-y-auto no-scrollbar font-sans bg-black snap-y snap-proximity"
      aria-label="Menu catalog"
    >

      {/* ════════════════════════════════════════════════
          HERO SECTION — snap point 1
          ════════════════════════════════════════════════ */}
      <section
        ref={heroRef}
        className="relative h-screen min-h-[600px] w-full overflow-hidden snap-start"
        aria-label="Restaurant hero"
      >
        {/* ── Background image ── */}
        <div className="absolute inset-0">
          <Image
            src={bannerSrc}
            alt={restaurant.name}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
        </div>

        {/* ── Gradient overlay (left-heavy for text readability) ── */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-black/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

        {/* ── Hero navigation ── */}
        <nav
          className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-6 md:px-10 py-5 md:py-7"
          aria-label="Restaurant navigation"
        >
          {/* Logo + restaurant info */}
          <div className="flex items-center gap-3">
            <div className="bg-white text-zinc-900 p-2 rounded-xl shadow-sm shrink-0">
              <Coffee className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="text-white font-bold text-sm md:text-base leading-tight">
                {restaurant.name}
              </span>
              <span className="text-white/55 text-[11px] md:text-xs font-medium tracking-wide">
                Table {tableNumber}
              </span>
            </div>
          </div>

          {/* Track Orders button */}
          <Link
            href={`/session/${tableToken}/track`}
            aria-label="Track your orders"
          >
            <div className="flex items-center gap-2 border border-white/40 bg-white/10 backdrop-blur-sm text-white rounded-full px-4 md:px-5 py-2 text-xs md:text-sm font-semibold hover:bg-white/20 active:bg-white/25 transition-all duration-200 cursor-pointer select-none">
              <ClipboardList className="w-4 h-4" aria-hidden="true" />
              Track Orders
            </div>
          </Link>
        </nav>

        {/* ── Hero content ── */}
        <div className="absolute bottom-0 left-0 right-0 px-6 md:px-10 pb-20 md:pb-28">
          <div className="max-w-2xl">
            {/* Heading */}
            <motion.h1
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
              className="text-[2.6rem] sm:text-5xl md:text-6xl lg:text-[4.5rem] font-black text-white leading-[1.04] tracking-tight mb-4"
            >
              Bold Flavors,
              <br />
              Warm Moments
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.25 }}
              className="text-white/70 text-base md:text-lg leading-relaxed mb-8 max-w-md"
            >
              A thoughtfully crafted menu inspired by global flavors and local
              ingredients.
            </motion.p>

            {/* Search bar */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.4 }}
              className="relative w-full max-w-[640px]"
            >
              <Search
                className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search for dishes, drinks..."
                aria-label="Search menu items"
                className="w-full h-[52px] md:h-[60px] rounded-full bg-white shadow-2xl shadow-black/30 pl-[52px] pr-14 text-sm md:text-base text-zinc-900 placeholder:text-zinc-400 outline-none focus:ring-2 focus:ring-white/50 transition-shadow"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  className="absolute right-5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </motion.div>
          </div>
        </div>

        {/* ── Scroll indicator ── */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2, duration: 0.6 }}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 text-white/40 pointer-events-none"
          aria-hidden="true"
        >
          <span className="text-[11px] font-medium tracking-widest uppercase">
            Explore
          </span>
          <ChevronDown className="w-4 h-4 animate-bounce" />
        </motion.div>
      </section>

      {/* ════════════════════════════════════════════════
          MENU SECTION — snap point 2
          ════════════════════════════════════════════════ */}
      <section
        ref={menuRef}
        className="bg-zinc-50 dark:bg-zinc-950 min-h-screen snap-start"
        aria-label="Menu"
      >
        {/* ── Sticky header: compact nav + categories ── */}
        <div className="sticky top-0 z-40 bg-white/96 dark:bg-zinc-950/96 backdrop-blur-md border-b border-zinc-200/60 dark:border-zinc-800/60 shadow-sm shadow-black/[0.04]">

          {/* Compact restaurant info row (only shows when hero is off-screen) */}
          <AnimatePresence>
            {isScrolledPastHero && (
              <motion.div
                key="sticky-nav"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="flex items-center justify-between px-4 md:px-8 pt-3 pb-1">
                  <div className="flex items-center gap-2">
                    <div className="bg-zinc-950 text-white dark:bg-white dark:text-black p-1.5 rounded-lg shrink-0">
                      <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-bold text-[13px] text-zinc-900 dark:text-zinc-50 leading-tight">
                        {restaurant.name}
                      </span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">
                        Table {tableNumber}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Search toggle */}
                    <button
                      type="button"
                      onClick={() => setIsSearchOpen((v) => !v)}
                      aria-label={isSearchOpen ? 'Close search' : 'Open search'}
                      aria-expanded={isSearchOpen}
                      className={cn(
                        'p-2 rounded-full transition-colors',
                        isSearchOpen
                          ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900',
                      )}
                    >
                      {isSearchOpen ? (
                        <X className="w-4 h-4" />
                      ) : (
                        <Search className="w-4 h-4" />
                      )}
                    </button>

                    {/* Track orders */}
                    <Link
                      href={`/session/${tableToken}/track`}
                      aria-label="Track your orders"
                    >
                      <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 rounded-full px-3 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors cursor-pointer">
                        <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                        Track Orders
                      </div>
                    </Link>
                  </div>
                </div>

                {/* Expandable sticky search */}
                <AnimatePresence>
                  {isSearchOpen && (
                    <motion.div
                      key="sticky-search"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: 'easeInOut' }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 md:px-8 pb-2 pt-1">
                        <div className="relative">
                          <Search
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            ref={stickySearchRef}
                            type="search"
                            value={searchInput}
                            onChange={(e) => handleSearchChange(e.target.value)}
                            placeholder="Search dishes, drinks..."
                            aria-label="Search menu items"
                            className="w-full h-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 pl-9 pr-9 text-sm text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-400 outline-none focus:ring-2 focus:ring-zinc-300 dark:focus:ring-zinc-700 transition-all"
                          />
                          {searchInput && (
                            <button
                              type="button"
                              onClick={clearSearch}
                              aria-label="Clear search"
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Category pills ── */}
          <div
            role="tablist"
            aria-label="Menu categories"
            className="flex gap-2 overflow-x-auto no-scrollbar px-4 md:px-8 py-3"
          >
            <CategoryPill
              label="All Items"
              isActive={selectedCategoryId === 'all'}
              onClick={() => setSelectedCategoryId('all')}
            />
            {categories.map((cat) => (
              <CategoryPill
                key={cat.id}
                label={cat.name}
                isActive={selectedCategoryId === cat.id}
                onClick={() => setSelectedCategoryId(cat.id)}
              />
            ))}
          </div>
        </div>

        {/* ── Search query indicator ── */}
        <AnimatePresence>
          {searchQuery && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="px-4 md:px-8 pt-4 flex items-center gap-2">
                <span className="text-sm text-zinc-500 dark:text-zinc-400">
                  Results for{' '}
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    &ldquo;{searchQuery}&rdquo;
                  </span>
                  {' '}— {filteredItems.length}{' '}
                  {filteredItems.length === 1 ? 'dish' : 'dishes'}
                </span>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 underline transition-colors"
                >
                  Clear
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Menu grid ── */}
        <div className="px-4 md:px-8 lg:px-12 py-6 md:py-8 pb-28 md:pb-10">
          {filteredItems.length === 0 ? (
            <EmptyState hasSearch={!!searchQuery} onClear={clearSearch} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
              {filteredItems.map((item, i) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px', root: scrollContainerRef }}
                  transition={{
                    duration: 0.45,
                    ease: [0.22, 1, 0.36, 1],
                    delay: Math.min(i % 3, 2) * 0.06,
                  }}
                >
                  <FoodCard
                    item={item}
                    quantity={cartQuantities[item.id] || 0}
                    onQuantityChange={(q) => handleQuantityChange(item, q)}
                  />
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ════════════════════════════════════════════════
          MOBILE BOTTOM NAV
          position:fixed is relative to viewport, unaffected
          by the div scroll container.
          ════════════════════════════════════════════════ */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-white/96 dark:bg-zinc-950/96 backdrop-blur-md border-t border-zinc-200/60 dark:border-zinc-800/60"
        aria-label="Bottom navigation"
      >
        <div className="flex items-center justify-around px-6 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          {/* Menu tab */}
          <button
            type="button"
            className="flex flex-col items-center gap-1 min-w-[60px] text-zinc-900 dark:text-zinc-50"
            aria-current="page"
            aria-label="Menu"
          >
            <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-bold">Menu</span>
          </button>

          {/* Orders tab */}
          <Link
            href={`/session/${tableToken}/track`}
            className="flex flex-col items-center gap-1 min-w-[60px] text-zinc-400 dark:text-zinc-500"
            aria-label="Track orders"
          >
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-medium">Orders</span>
          </Link>

          {/* Cart tab */}
          <CartSheet
            tableToken={tableToken}
            trigger={
              <button
                type="button"
                className="flex flex-col items-center gap-1 min-w-[60px] text-zinc-400 dark:text-zinc-500 relative"
                aria-label={`Cart, ${totalCartItems} items`}
              >
                <div className="relative">
                  <ShoppingCart className="w-5 h-5" aria-hidden="true" />
                  <AnimatePresence>
                    {totalCartItems > 0 && (
                      <motion.span
                        key="badge"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        className="absolute -top-1.5 -right-2 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-[9px] font-black rounded-full min-w-[16px] h-4 flex items-center justify-center px-1 tabular-nums"
                      >
                        {totalCartItems > 99 ? '99+' : totalCartItems}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <span className="text-[10px] font-medium">Cart</span>
              </button>
            }
          />
        </div>
      </nav>

      {/* ════════════════════════════════════════════════
          DESKTOP FLOATING CART BUTTON
          ════════════════════════════════════════════════ */}
      <AnimatePresence>
        {totalCartItems > 0 && (
          <motion.div
            key="desktop-cart"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="hidden md:flex fixed bottom-8 right-8 z-50"
          >
            <CartSheet
              tableToken={tableToken}
              trigger={
                <button
                  type="button"
                  className="flex items-center gap-2.5 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 rounded-full h-[52px] px-7 shadow-2xl shadow-black/30 hover:scale-[1.03] active:scale-[0.97] transition-transform font-bold text-sm"
                  aria-label={`View cart with ${totalCartItems} items`}
                >
                  <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                  View Cart
                  <span className="bg-white/20 dark:bg-black/15 rounded-full px-2 py-0.5 text-xs tabular-nums">
                    {totalCartItems}
                  </span>
                </button>
              }
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */
/* Sub-components                                              */
/* ─────────────────────────────────────────────────────────── */

interface CategoryPillProps {
  label: string;
  isActive: boolean;
  onClick: () => void;
}

function CategoryPill({ label, isActive, onClick }: CategoryPillProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500',
        isActive
          ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 hover:text-zinc-800 dark:hover:text-zinc-200',
      )}
    >
      {label}
    </button>
  );
}

interface EmptyStateProps {
  hasSearch: boolean;
  onClear: () => void;
}

function EmptyState({ hasSearch, onClear }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4 text-zinc-400 dark:text-zinc-600">
      <div className="bg-zinc-100 dark:bg-zinc-900 p-5 rounded-2xl">
        <UtensilsCrossed className="w-10 h-10 stroke-[1.5]" aria-hidden="true" />
      </div>
      <div className="text-center space-y-1">
        <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">
          {hasSearch ? 'No dishes match your search' : 'No items available'}
        </p>
        <p className="text-xs text-zinc-400 dark:text-zinc-600">
          {hasSearch
            ? 'Try a different keyword or browse by category'
            : 'Check back later for our menu'}
        </p>
      </div>
      {hasSearch && (
        <button
          type="button"
          onClick={onClear}
          className="text-xs text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 rounded-full px-4 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
        >
          Clear search
        </button>
      )}
    </div>
  );
}
