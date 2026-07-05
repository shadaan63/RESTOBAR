'use client';

import Image from 'next/image';
import { QuantitySelector } from '@/components/ui/quantity-selector';
import { Flame, Star, Heart, AlertCircle, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { cn } from '@/lib/utils';

/* ─────────────────────────────────────────────────────────── */
/* Types                                                        */
/* ─────────────────────────────────────────────────────────── */

export interface FoodItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  calories?: number;
  isVeg: boolean;
  isFeatured: boolean;
  isAvailable: boolean;
  category_id?: string;
}

interface FoodCardProps {
  item: FoodItem;
  quantity: number;
  onQuantityChange: (quantity: number) => void;
  currencySymbol?: string;
}

/* ─────────────────────────────────────────────────────────── */
/* Veg / Non-Veg indicator — dot that expands on hover/click  */
/* ─────────────────────────────────────────────────────────── */

interface FoodTypeBadgeProps {
  isVeg: boolean;
}

function FoodTypeBadge({ isVeg }: FoodTypeBadgeProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <motion.button
      type="button"
      aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      onHoverStart={() => setIsExpanded(true)}
      onHoverEnd={() => setIsExpanded(false)}
      onClick={() => setIsExpanded((v) => !v)}
      className={cn(
        'inline-flex items-center overflow-hidden rounded-full shadow-md cursor-pointer select-none outline-none',
        isVeg ? 'bg-emerald-500' : 'bg-red-500',
      )}
    >
      {/* Always-visible dot (FSSAI-style) */}
      <span className="p-[5px] flex items-center justify-center shrink-0">
        <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-white/60 flex items-center justify-center">
          {isVeg ? (
            <span className="w-1 h-1 rounded-full bg-white block" aria-hidden="true" />
          ) : (
            /* FSSAI non-veg triangle */
            <span
              className="w-0 h-0 block"
              style={{
                borderLeft: '3px solid transparent',
                borderRight: '3px solid transparent',
                borderBottom: '5px solid white',
              }}
              aria-hidden="true"
            />
          )}
        </span>
      </span>

      {/* Expandable label */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.span
            key="label"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 'auto', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.25, 0.1, 0.25, 1] }}
            className="text-white text-[11px] font-bold whitespace-nowrap leading-none overflow-hidden pr-2"
          >
            {isVeg ? 'Veg' : 'Non-Veg'}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/* ─────────────────────────────────────────────────────────── */
/* Placeholder image                                           */
/* ─────────────────────────────────────────────────────────── */

function ImagePlaceholder({ name }: { name: string }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-zinc-100 dark:bg-zinc-900 text-zinc-300 dark:text-zinc-700">
      <div className="w-12 h-12 rounded-full bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center">
        <span className="text-lg font-bold text-zinc-400 dark:text-zinc-600">
          {name.charAt(0).toUpperCase()}
        </span>
      </div>
      <span className="text-xs text-zinc-400 dark:text-zinc-600 font-medium px-4 text-center line-clamp-1">
        {name}
      </span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */
/* FoodCard                                                    */
/* ─────────────────────────────────────────────────────────── */

export function FoodCard({
  item,
  quantity,
  onQuantityChange,
  currencySymbol = '₹',
}: FoodCardProps) {
  const {
    name,
    description,
    price,
    imageUrl,
    calories,
    isVeg,
    isFeatured,
    isAvailable,
  } = item;

  const [isFavourited, setIsFavourited] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const handleAdd = () => onQuantityChange(1);

  return (
    <article
      className={`
        group relative flex flex-col bg-white dark:bg-zinc-900
        rounded-2xl overflow-hidden
        border border-zinc-100 dark:border-zinc-800/80
        shadow-sm hover:shadow-xl hover:shadow-zinc-200/60 dark:hover:shadow-black/40
        hover:-translate-y-1
        transition-all duration-300 ease-out
        ${!isAvailable ? 'opacity-75' : ''}
      `}
      aria-label={`${name}, ${currencySymbol}${Math.round(price)}`}
    >
      {/* ─── Image container ─── */}
      <div className="relative aspect-[16/10] w-full bg-white dark:bg-zinc-950 overflow-hidden shrink-0">
        {imageUrl ? (
          <>
            {/* Skeleton shimmer while loading */}
            {!imageLoaded && (
              <div className="absolute inset-0 bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
            )}
            <Image
              src={imageUrl}
              alt={name}
              width={480}
              height={300}
              onLoad={() => setImageLoaded(true)}
              className={`
                w-full h-full object-contain object-center p-3
                transition-all duration-500
                group-hover:scale-[1.04]
                ${imageLoaded ? 'opacity-100' : 'opacity-0'}
              `}
            />
          </>
        ) : (
          <ImagePlaceholder name={name} />
        )}

        {/* ── Top-left: Veg / Non-Veg + Featured badges ── */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10">
          <FoodTypeBadge isVeg={isVeg} />
          {isFeatured && (
            <span
              className="p-[5px] rounded-full bg-amber-500/90 backdrop-blur-sm shadow-md flex items-center justify-center"
              aria-label="Featured item"
            >
              <Star className="w-3 h-3 fill-white text-white" aria-hidden="true" />
            </span>
          )}
        </div>

        {/* ── Top-right: unavailable overlay ── */}
        {!isAvailable && (
          <div className="absolute inset-0 bg-black/45 flex items-center justify-center z-10">
            <span className="bg-white/95 dark:bg-zinc-900/95 text-zinc-700 dark:text-zinc-300 text-xs font-bold rounded-full px-4 py-1.5 shadow">
              Unavailable
            </span>
          </div>
        )}

        {/* ── Bottom-left: Calories ── */}
        {calories !== undefined && calories > 0 && (
          <div className="absolute bottom-3 left-3 z-10">
            <span className="inline-flex items-center gap-1 bg-black/60 backdrop-blur-sm text-white rounded-full px-2.5 py-1 text-[11px] font-semibold shadow">
              <Flame className="w-3 h-3 text-amber-400" aria-hidden="true" />
              {calories} kcal
            </span>
          </div>
        )}
      </div>

      {/* ─── Card body ─── */}
      <div className="flex flex-col flex-1 p-4 gap-2.5">

        {/* Name + Price row */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold text-zinc-900 dark:text-zinc-50 text-[15px] leading-snug flex-1">
            {name}
          </h3>
          <span
            className="
              font-extrabold text-zinc-950 dark:text-zinc-50 text-[15px]
              shrink-0 tabular-nums
              group-hover:text-indigo-600 dark:group-hover:text-indigo-400
              transition-colors duration-200
            "
          >
            {currencySymbol}
            {Math.round(price)}
          </span>
        </div>

        {/* Description */}
        {description && (
          <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed line-clamp-2 flex-1">
            {description}
          </p>
        )}

        {/* ─── CTA row ─── */}
        <div className="flex items-center justify-between pt-2 mt-auto">
          {/* Left: Add/Quantity control */}
          {isAvailable ? (
            <AnimatePresence mode="wait" initial={false}>
              {quantity > 0 ? (
                <motion.div
                  key="qty"
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                >
                  <QuantitySelector
                    quantity={quantity}
                    onIncrement={() => onQuantityChange(quantity + 1)}
                    onDecrement={() => onQuantityChange(quantity - 1)}
                    min={0}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="add"
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                >
                  <button
                    type="button"
                    onClick={handleAdd}
                    aria-label={`Add ${name} to cart`}
                    className="
                      inline-flex items-center gap-1.5
                      bg-zinc-950 dark:bg-white
                      text-white dark:text-zinc-950
                      rounded-full h-8 px-4 text-xs font-bold
                      shadow-sm
                      hover:scale-[1.04] active:scale-[0.97]
                      transition-transform duration-150
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500
                    "
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add Item
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          ) : (
            <div className="flex items-center gap-1.5 text-zinc-400 dark:text-zinc-600 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              Unavailable
            </div>
          )}

          {/* Right: Favourite / heart */}
          <motion.button
            type="button"
            onClick={() => setIsFavourited((v) => !v)}
            aria-label={isFavourited ? 'Remove from favourites' : 'Add to favourites'}
            aria-pressed={isFavourited}
            whileTap={{ scale: 0.8 }}
            className="p-1.5 rounded-full text-zinc-300 dark:text-zinc-600 hover:text-rose-400 dark:hover:text-rose-400 transition-colors"
          >
            <Heart
              className={`w-4 h-4 transition-colors duration-200 ${
                isFavourited
                  ? 'fill-rose-500 text-rose-500'
                  : 'fill-none'
              }`}
              aria-hidden="true"
            />
          </motion.button>
        </div>
      </div>
    </article>
  );
}
