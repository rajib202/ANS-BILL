import React from 'react';
import { FirmConfig } from '../lib/firms';

export const DCG_WORDMARK_LIGHT_BG = '/assets/bill/logos/dcg_wordmark.png';
export const DCG_WORDMARK_DARK_BG = '/assets/bill/logos/dcg_wordmark_white.png';

export function isDcgFirm(firm?: Pick<FirmConfig, 'id'> | null): boolean {
  return firm?.id === 'dcg';
}

export function isDefaultDcgName(name?: string | null): boolean {
  const normalized = String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return !normalized || normalized === 'dibrugarh car graphix' || normalized === 'dibrugarh car graphicx';
}

interface DcgWordmarkProps {
  /** 'light-surface' renders black+red ink; 'dark-surface' renders white+red ink */
  surface?: 'light-surface' | 'dark-surface';
  heightPx?: number;
  maxWidth?: string;
  align?: 'left' | 'center' | 'right';
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Pixel-faithful stylized DIBRUGARH CAR GRAPHIX wordmark matching the brand logo
 * (slanted motorsport face, crimson CAR, oversized diagonal crimson X).
 */
export const DcgWordmark: React.FC<DcgWordmarkProps> = ({
  surface = 'light-surface',
  heightPx,
  maxWidth = '100%',
  align = 'left',
  className = '',
  style,
}) => {
  const src = surface === 'dark-surface' ? DCG_WORDMARK_DARK_BG : DCG_WORDMARK_LIGHT_BG;
  const objectPos =
    align === 'center' ? 'center center' : align === 'right' ? 'right center' : 'left center';

  return (
    <img
      src={src}
      alt="DIBRUGARH CAR GRAPHIX"
      draggable={false}
      className={`block select-none object-contain ${className}`}
      style={{
        height: heightPx ? `${heightPx}px` : undefined,
        width: 'auto',
        maxWidth,
        objectPosition: objectPos,
        ...style,
      }}
    />
  );
};
