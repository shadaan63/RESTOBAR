"use client";
import React, { useRef, useEffect, useState } from "react";

export const TextHoverEffect = ({
  text,
}: {
  text: string;
  duration?: number;
  automatic?: boolean;
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const radialGradRef = useRef<SVGRadialGradientElement>(null);
  const rafRef = useRef<number | null>(null);
  const targetRef = useRef({ cx: 50, cy: 50 });
  const currentRef = useRef({ cx: 50, cy: 50 });
  const [hovered, setHovered] = useState(false);

  // Lerp factor — 0.12 provides a smooth, buttery follow lag
  const LERP = 0.12;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onMove = (e: MouseEvent) => {
      const rect = svg.getBoundingClientRect();
      targetRef.current = {
        cx: ((e.clientX - rect.left) / rect.width) * 100,
        cy: ((e.clientY - rect.top) / rect.height) * 100,
      };
    };

    const onEnter = () => {
      setHovered(true);
    };

    const onLeave = () => {
      setHovered(false);
    };

    svg.addEventListener("mousemove", onMove);
    svg.addEventListener("mouseenter", onEnter);
    svg.addEventListener("mouseleave", onLeave);

    // Dynamic animation loop for gradient coordinates
    const tick = () => {
      currentRef.current.cx += (targetRef.current.cx - currentRef.current.cx) * LERP;
      currentRef.current.cy += (targetRef.current.cy - currentRef.current.cy) * LERP;

      if (radialGradRef.current) {
        radialGradRef.current.setAttribute("cx", `${currentRef.current.cx}%`);
        radialGradRef.current.setAttribute("cy", `${currentRef.current.cy}%`);
      }

      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      svg.removeEventListener("mousemove", onMove);
      svg.removeEventListener("mouseenter", onEnter);
      svg.removeEventListener("mouseleave", onLeave);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      width="100%"
      height="100%"
      viewBox="0 0 300 100"
      xmlns="http://www.w3.org/2000/svg"
      className="select-none"
    >
      <defs>
        {/* Spotlight radial gradient tracking the mouse */}
        <radialGradient
          ref={radialGradRef}
          id="spotlightGlow"
          gradientUnits="userSpaceOnUse"
          cx="50%"
          cy="50%"
          r="35%"
        >
          {/* Core closest to cursor: Bright Cyan */}
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="1" />
          {/* Mid-range: Indigo */}
          <stop offset="45%" stopColor="#6366f1" stopOpacity="0.8" />
          {/* Outer edge: Transparent fadeout */}
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Base Layer: Subtle/dark outline against black background */}
      <text
        x="50%"
        y="50%"
        textAnchor="middle"
        dominantBaseline="middle"
        strokeWidth="0.3"
        className="font-[helvetica] font-bold stroke-zinc-800 dark:stroke-zinc-800/60 fill-transparent text-7xl"
      >
        {text}
      </text>

      {/* Spotlight Layer: Colored outlines revealed via cursor proximity */}
      <text
        x="50%"
        y="50%"
        textAnchor="middle"
        dominantBaseline="middle"
        stroke="url(#spotlightGlow)"
        strokeWidth="0.35"
        className="font-[helvetica] font-bold fill-transparent text-7xl transition-opacity duration-300 pointer-events-none"
        style={{ opacity: hovered ? 1 : 0 }}
      >
        {text}
      </text>
    </svg>
  );
};
