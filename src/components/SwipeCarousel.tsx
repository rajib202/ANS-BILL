import React, { useCallback, useEffect, useRef, useState } from 'react';

interface SwipeCarouselProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  /** Hex/CSS color matching the parent bar background for soft edge fade gradients */
  fadeColor?: string;
  fadeWidth?: number;
  ariaLabel?: string;
}

/**
 * Horizontal manual swipe carousel with hidden scrollbars and dynamic
 * left/right edge fades that only appear when more content overflows.
 */
export const SwipeCarousel: React.FC<SwipeCarouselProps> = ({
  children,
  className = '',
  contentClassName = '',
  fadeColor = '#ffffff',
  fadeWidth = 28,
  ariaLabel,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateFades();

    const ro = new ResizeObserver(updateFades);
    ro.observe(el);
    if (el.firstElementChild) {
      ro.observe(el.firstElementChild);
    }

    const mo = new MutationObserver(updateFades);
    mo.observe(el, { childList: true, subtree: true, attributes: true });

    window.addEventListener('resize', updateFades);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', updateFades);
    };
  }, [updateFades]);

  return (
    <div className={`relative min-w-0 max-w-full ${className}`}>
      {/* Left dynamic edge fade */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 bottom-0 z-10 transition-opacity duration-150 ${
          canScrollLeft ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          width: `${fadeWidth}px`,
          background: `linear-gradient(to right, ${fadeColor} 0%, transparent 100%)`,
        }}
      />

      <div
        ref={scrollRef}
        onScroll={updateFades}
        aria-label={ariaLabel}
        className={`no-scrollbar overflow-x-auto overflow-y-hidden scroll-smooth touch-pan-x overscroll-x-contain ${contentClassName}`}
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {children}
      </div>

      {/* Right dynamic edge fade */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute right-0 top-0 bottom-0 z-10 transition-opacity duration-150 ${
          canScrollRight ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          width: `${fadeWidth}px`,
          background: `linear-gradient(to left, ${fadeColor} 0%, transparent 100%)`,
        }}
      />
    </div>
  );
};
