'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import {
  Check,
  X,
  ZoomIn,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Compass,
  Grid,
  RefreshCw,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Types & Constants                                                  */
/* ------------------------------------------------------------------ */

interface ImageCropperProps {
  imageSrc: string;
  aspectRatio?: number; // width/height. 0 = free form. Default 1.5
  onCropComplete: (croppedBlob: Blob) => void;
  onCancel: () => void;
}

const PRESET_RATIOS = [
  { label: '1:1', value: 1 },
  { label: '3:2', value: 1.5 },
  { label: '4:3', value: 4 / 3 },
  { label: '16:9', value: 16 / 9 },
  { label: 'Free', value: 0 },
];

const MIN_ZOOM = 1.0;
const MAX_ZOOM = 4.0;
const ZOOM_STEP = 0.05;
const OUTPUT_WIDTH = 1200;
const JPEG_QUALITY = 0.92;

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Distance between two touch points. */
function touchDistance(a: React.Touch | Touch, b: React.Touch | Touch): number {
  const dx = a.clientX - b.clientX;
  const dy = a.clientY - b.clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Compute the minimum scale that makes an image COVER (fill) the viewport
 * with no empty space. Uses Math.max of width/height ratios.
 */
function coverScale(
  imgW: number,
  imgH: number,
  vpW: number,
  vpH: number,
): number {
  return Math.max(vpW / imgW, vpH / imgH);
}

/**
 * Clamp pan so the scaled image always covers the viewport.
 * The image center is at (vpW/2 + panX, vpH/2 + panY).
 * We need every viewport edge to be covered by the image.
 */
function clampPan(
  panX: number,
  panY: number,
  scaledW: number,
  scaledH: number,
  vpW: number,
  vpH: number,
): { x: number; y: number } {
  // Maximum allowed absolute pan in each axis
  const maxPanX = Math.max(0, (scaledW - vpW) / 2);
  const maxPanY = Math.max(0, (scaledH - vpH) / 2);
  return {
    x: Math.max(-maxPanX, Math.min(maxPanX, panX)),
    y: Math.max(-maxPanY, Math.min(maxPanY, panY)),
  };
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function ImageCropper({
  imageSrc,
  aspectRatio: initialAspectRatio = 1.5,
  onCropComplete,
  onCancel,
}: ImageCropperProps) {
  /* ---- state ---- */
  const [aspectRatio, setAspectRatio] = useState<number>(initialAspectRatio);
  const [zoom, setZoom] = useState<number>(MIN_ZOOM);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [stepRotation, setStepRotation] = useState<number>(0); // 0 | 90 | 180 | 270
  const [straighten, setStraighten] = useState<number>(0); // -45 to 45
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [baseScale, setBaseScale] = useState(1);

  /* ---- refs ---- */
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const panStartRef = useRef({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(MIN_ZOOM);

  /* ---- derived viewport size helper ---- */
  const getViewport = useCallback(() => {
    const el = containerRef.current;
    if (!el) return { w: 300, h: 200 };
    return { w: el.clientWidth, h: el.clientHeight };
  }, []);

  const getImgNatural = useCallback(() => {
    const img = imageRef.current;
    if (!img) return { w: 1, h: 1 };
    return { w: img.naturalWidth, h: img.naturalHeight };
  }, []);

  /* ---- compute & apply auto-cover base scale ---- */
  const computeBaseScale = useCallback(() => {
    const { w: vpW, h: vpH } = getViewport();
    const { w: imgW, h: imgH } = getImgNatural();
    if (imgW === 0 || imgH === 0) return 1;
    return coverScale(imgW, imgH, vpW, vpH);
  }, [getViewport, getImgNatural]);

  /* Recompute base scale when image loads or aspect ratio changes */
  const recalcBaseScale = useCallback(() => {
    const bs = computeBaseScale();
    setBaseScale(bs);
    return bs;
  }, [computeBaseScale]);

  /* ---- Reset everything to defaults ---- */
  const resetAll = useCallback(() => {
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
    setStepRotation(0);
    setStraighten(0);
    setFlipH(false);
    setFlipV(false);
  }, []);

  /* ---- On image load ---- */
  const handleImageLoad = useCallback(() => {
    setImageLoaded(true);
    // Wait a tick for the container to have layout
    requestAnimationFrame(() => {
      recalcBaseScale();
    });
  }, [recalcBaseScale]);

  /* ---- On aspect ratio change, reset pan & recalc ---- */
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setZoom(MIN_ZOOM);
    if (imageLoaded) {
      requestAnimationFrame(() => {
        recalcBaseScale();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspectRatio, imageSrc]);

  /* ---- Clamp helper using current state ---- */
  const clampCurrentPan = useCallback(
    (px: number, py: number, z: number) => {
      const { w: vpW, h: vpH } = getViewport();
      const { w: imgW, h: imgH } = getImgNatural();
      const scaledW = imgW * baseScale * z;
      const scaledH = imgH * baseScale * z;
      return clampPan(px, py, scaledW, scaledH, vpW, vpH);
    },
    [getViewport, getImgNatural, baseScale],
  );

  /* ---------------------------------------------------------------- */
  /*  PAN — Mouse                                                      */
  /* ---------------------------------------------------------------- */

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!imageLoaded) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    panStartRef.current = { ...pan };
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const raw = {
        x: panStartRef.current.x + dx,
        y: panStartRef.current.y + dy,
      };
      setPan(clampCurrentPan(raw.x, raw.y, zoom));
    },
    [isDragging, zoom, clampCurrentPan],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  /* Document-level listeners for drag continuation */
  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  /* ---------------------------------------------------------------- */
  /*  PAN — Touch (single finger) + PINCH (two fingers)                */
  /* ---------------------------------------------------------------- */

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!imageLoaded) return;

    if (e.touches.length === 2) {
      // Pinch start
      pinchStartDistRef.current = touchDistance(e.touches[0], e.touches[1]);
      pinchStartZoomRef.current = zoom;
      return;
    }

    if (e.touches.length === 1) {
      setIsDragging(true);
      const t = e.touches[0];
      dragStartRef.current = { x: t.clientX, y: t.clientY };
      panStartRef.current = { ...pan };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!imageLoaded) return;

    if (e.touches.length === 2 && pinchStartDistRef.current !== null) {
      // Pinch zoom
      const newDist = touchDistance(e.touches[0], e.touches[1]);
      const ratio = newDist / pinchStartDistRef.current;
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pinchStartZoomRef.current * ratio),
      );
      setZoom(nextZoom);
      setPan((prev) => clampCurrentPan(prev.x, prev.y, nextZoom));
      return;
    }

    if (e.touches.length === 1 && isDragging) {
      const t = e.touches[0];
      const dx = t.clientX - dragStartRef.current.x;
      const dy = t.clientY - dragStartRef.current.y;
      const raw = {
        x: panStartRef.current.x + dx,
        y: panStartRef.current.y + dy,
      };
      setPan(clampCurrentPan(raw.x, raw.y, zoom));
    }
  };

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null;
    setIsDragging(false);
  };

  /* ---------------------------------------------------------------- */
  /*  SCROLL-TO-ZOOM                                                   */
  /* ---------------------------------------------------------------- */

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      const direction = e.deltaY < 0 ? 1 : -1;
      setZoom((prev) => {
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + direction * ZOOM_STEP));
        setPan((p) => clampCurrentPan(p.x, p.y, next));
        return next;
      });
    },
    [clampCurrentPan],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  /* ---------------------------------------------------------------- */
  /*  ZOOM SLIDER HANDLER                                              */
  /* ---------------------------------------------------------------- */

  const handleZoomSlider = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = parseFloat(e.target.value);
    setZoom(next);
    setPan((prev) => clampCurrentPan(prev.x, prev.y, next));
  };

  /* ---------------------------------------------------------------- */
  /*  STEP ROTATION (90°)                                              */
  /* ---------------------------------------------------------------- */

  const handleRotate90 = () => {
    setStepRotation((prev) => (prev + 90) % 360);
  };

  /* ---------------------------------------------------------------- */
  /*  RESET STRAIGHTEN                                                 */
  /* ---------------------------------------------------------------- */

  const handleResetStraighten = () => {
    setStraighten(0);
  };

  /* ---------------------------------------------------------------- */
  /*  CANVAS EXPORT                                                    */
  /* ---------------------------------------------------------------- */

  const handleApplyCrop = async () => {
    const img = imageRef.current;
    const container = containerRef.current;
    if (!img || !container) return;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Output dimensions
    const outW = OUTPUT_WIDTH;
    let outH: number;
    if (aspectRatio > 0) {
      outH = Math.round(outW / aspectRatio);
    } else {
      outH = Math.round(outW / (img.naturalWidth / img.naturalHeight));
    }
    canvas.width = outW;
    canvas.height = outH;

    // Black fill for safety
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, outW, outH);
    ctx.save();

    // 1. Translate to canvas center
    ctx.translate(outW / 2, outH / 2);

    // 2. Apply 90° step rotation
    ctx.rotate((stepRotation * Math.PI) / 180);

    // 3. Apply straighten rotation
    ctx.rotate((straighten * Math.PI) / 180);

    // 4. Apply flip transforms
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);

    // 5. Compute base cover scale for canvas dimensions
    const canvasCoverScale = coverScale(img.naturalWidth, img.naturalHeight, outW, outH);

    // 6. Multiply by user zoom
    const finalScale = canvasCoverScale * zoom;

    // 7. Compute pan offset scaled from preview coords to canvas coords
    const previewW = container.clientWidth;
    const previewH = container.clientHeight;
    const scaleX = outW / previewW;
    const scaleY = outH / previewH;
    const drawPanX = pan.x * scaleX;
    const drawPanY = pan.y * scaleY;

    // 8. Draw image centered with pan offset
    const drawW = img.naturalWidth * finalScale;
    const drawH = img.naturalHeight * finalScale;
    ctx.drawImage(
      img,
      -drawW / 2 + drawPanX,
      -drawH / 2 + drawPanY,
      drawW,
      drawH,
    );

    ctx.restore();

    canvas.toBlob(
      (blob) => {
        if (blob) {
          onCropComplete(blob);
        }
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
  };

  /* ---------------------------------------------------------------- */
  /*  IMAGE TRANSFORM STYLE                                            */
  /* ---------------------------------------------------------------- */

  const imgTransformStyle: React.CSSProperties = {
    transform: [
      `translate(${pan.x}px, ${pan.y}px)`,
      `rotate(${stepRotation}deg)`,
      `rotate(${straighten}deg)`,
      `scale(${baseScale * zoom})`,
      flipH ? 'scaleX(-1)' : '',
      flipV ? 'scaleY(-1)' : '',
    ]
      .filter(Boolean)
      .join(' '),
    transition: isDragging
      ? 'none'
      : 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
    transformOrigin: 'center center',
  };

  /* ---------------------------------------------------------------- */
  /*  RENDER                                                           */
  /* ---------------------------------------------------------------- */

  return (
    <div className="flex flex-col gap-5 w-full max-w-lg bg-white dark:bg-zinc-950 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 animate-in fade-in slide-in-from-bottom-3 duration-300">
      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-wider flex items-center gap-1.5">
            <Grid className="w-4 h-4 text-zinc-500" />
            Crop &amp; Adjust
          </h3>
          <p className="text-[10px] text-zinc-400 font-bold uppercase mt-0.5">
            Drag to reposition · Scroll to zoom
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="w-8 h-8 rounded-full bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* ── Viewport ── */}
      <div className="space-y-4">
        <div
          ref={containerRef}
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="w-full h-72 bg-zinc-950 rounded-2xl relative overflow-hidden cursor-move select-none flex items-center justify-center"
        >
          {/* Image */}
          <img
            ref={imageRef}
            src={imageSrc}
            onLoad={handleImageLoad}
            alt="Crop source"
            className="max-w-none max-h-none pointer-events-none select-none"
            draggable={false}
            style={imgTransformStyle}
          />

          {/* Rule of Thirds Grid */}
          <div
            className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
              isDragging ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {/* Vertical lines */}
            <div className="absolute top-0 bottom-0 left-1/3 w-px bg-white/25" />
            <div className="absolute top-0 bottom-0 left-2/3 w-px bg-white/25" />
            {/* Horizontal lines */}
            <div className="absolute left-0 right-0 top-1/3 h-px bg-white/25" />
            <div className="absolute left-0 right-0 top-2/3 h-px bg-white/25" />
          </div>

          {/* Crop mask – darkens outside crop bounds */}
          <div className="absolute inset-0 pointer-events-none rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" />
        </div>

        {/* ── Controls Panel ── */}
        <div className="space-y-4 bg-zinc-50/50 dark:bg-zinc-900/20 p-4 rounded-2xl border border-zinc-100 dark:border-zinc-900">
          {/* Aspect Ratio Presets */}
          <div className="space-y-2">
            <span className="text-[9px] font-black text-zinc-400 uppercase tracking-widest block">
              Aspect Ratio
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_RATIOS.map((ratio) => {
                const isActive = aspectRatio === ratio.value;
                return (
                  <button
                    key={ratio.label}
                    type="button"
                    onClick={() => setAspectRatio(ratio.value)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                      isActive
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-sm'
                        : 'bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
                    }`}
                  >
                    {ratio.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Zoom Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-[9px] font-black text-zinc-400 uppercase tracking-widest">
              <span className="flex items-center gap-1">
                <ZoomIn className="w-3.5 h-3.5" /> Zoom
              </span>
              <span className="text-zinc-700 dark:text-zinc-300 font-black tabular-nums">
                {zoom.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={ZOOM_STEP}
              value={zoom}
              onChange={handleZoomSlider}
              className="w-full h-1 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-900 dark:accent-white"
            />
          </div>

          {/* Straighten Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-[9px] font-black text-zinc-400 uppercase tracking-widest">
              <span className="flex items-center gap-1">
                <Compass className="w-3.5 h-3.5" /> Straighten
              </span>
              <span className="text-zinc-700 dark:text-zinc-300 font-black tabular-nums">
                {straighten}°
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={-45}
                max={45}
                step={1}
                value={straighten}
                onChange={(e) => setStraighten(parseInt(e.target.value))}
                className="w-full h-1 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-900 dark:accent-white"
              />
              <button
                type="button"
                onClick={handleResetStraighten}
                className="text-[9px] font-black text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 uppercase shrink-0 border border-zinc-200 dark:border-zinc-800 rounded-md px-1.5 py-0.5 bg-white dark:bg-zinc-950 transition-colors"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Transform Toolbar */}
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-black text-zinc-400 uppercase tracking-widest">
              Transform
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleRotate90}
                title="Rotate 90°"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setFlipH((v) => !v)}
                title="Flip Horizontal"
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                  flipH
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <FlipHorizontal2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setFlipV((v) => !v)}
                title="Flip Vertical"
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                  flipV
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <FlipVertical2 className="w-4 h-4" />
              </button>
              <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-1" />
              <button
                type="button"
                onClick={resetAll}
                title="Reset All"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Action Buttons ── */}
      <div className="flex gap-3">
        <Button
          type="button"
          onClick={onCancel}
          variant="outline"
          className="flex-1 rounded-xl h-11 font-bold text-xs border-zinc-200 dark:border-zinc-800"
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={handleApplyCrop}
          className="flex-1 bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 dark:text-zinc-950 text-white rounded-xl h-11 font-bold text-xs gap-1.5 shadow-none"
        >
          <Check className="w-4 h-4" />
          Apply Crop
        </Button>
      </div>
    </div>
  );
}
