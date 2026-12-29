import { getFontEmbedCSS } from 'html-to-image';

const FONT_EMBED_CACHE = new Map<string, Promise<string>>();

const GENERIC_FAMILIES = new Set([
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  '-apple-system',
  'ui-monospace',
  'ui-sans-serif',
  'ui-serif',
]);

function splitFontFamilies(cssFontFamily: string): string[] {
  return cssFontFamily
    .split(',')
    .map((part) => part.trim().replace(/^["']|["']$/g, ''))
    .filter((name) => name.length > 0 && !GENERIC_FAMILIES.has(name.toLowerCase()));
}

/**
 * Collects all distinct custom font families + weights actively used inside a DOM subtree
 * and ensures the browser has fetched and activated every face before measurement or capture.
 */
export async function ensureSubtreeFontsLoaded(root: HTMLElement): Promise<string[]> {
  if (typeof document === 'undefined' || !document.fonts) return [];

  try {
    await document.fonts.ready;
  } catch {
    // Ignore FontFaceSet rejection
  }

  const familyWeights = new Map<string, Set<string>>();
  const register = (famCss: string, weight = '400') => {
    for (const fam of splitFontFamilies(famCss)) {
      if (!familyWeights.has(fam)) familyWeights.set(fam, new Set(['400', '600', '700']));
      familyWeights.get(fam)!.add(weight);
    }
  };

  register(getComputedStyle(root).fontFamily, getComputedStyle(root).fontWeight || '400');

  const elements = root.querySelectorAll<HTMLElement>('*');
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const inlineFam = el.style.fontFamily;
    const cs = getComputedStyle(el);
    if (inlineFam || cs.fontFamily) {
      register(inlineFam || cs.fontFamily, cs.fontWeight || '400');
    }
  }

  const loadPromises: Promise<unknown>[] = [];
  const usedSignatures: string[] = [];

  familyWeights.forEach((weights, family) => {
    ['400', '500', '600', '700', '800'].forEach((w) => weights.add(w));
    const normalizedWeights = Array.from(
      new Set(
        Array.from(weights).map((w) =>
          w === 'normal' ? '400' : w === 'bold' ? '700' : w
        )
      )
    ).sort();
    usedSignatures.push(`${family}:${normalizedWeights.join(',')}`);
    normalizedWeights.forEach((w) => {
      loadPromises.push(
        document.fonts.load(`${w} 14px "${family}"`).catch(() => [])
      );
    });
  });

  if (loadPromises.length > 0) {
    await Promise.race([
      Promise.allSettled(loadPromises),
      new Promise<void>((resolve) => window.setTimeout(resolve, 3000)),
    ]);
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  return usedSignatures.sort();
}

/**
 * Generates and caches embedded `@font-face` CSS for `html-to-image` so offscreen SVG
 * `<foreignObject>` rendering uses the exact same custom fonts as the live preview.
 */
export async function getCachedFontEmbedCss(node: HTMLElement): Promise<string | undefined> {
  const usedSignatures = await ensureSubtreeFontsLoaded(node);
  const cacheKey = usedSignatures.join('|') || 'default';

  let pending = FONT_EMBED_CACHE.get(cacheKey);
  if (!pending) {
    pending = getFontEmbedCSS(node, { cacheBust: false }).catch(() => '');
    FONT_EMBED_CACHE.set(cacheKey, pending);
  }

  const css = await pending;
  if (!css) {
    // Allow retry next time if a transient network error occurred
    FONT_EMBED_CACHE.delete(cacheKey);
    return undefined;
  }
  return css;
}

/**
 * Normalizes text rendering metrics on cloned export roots so line-wrapping and glyph advance
 * stay consistent between browser preview and high-DPI PNG/PDF rasterization.
 */
export function applyNormalizedExportMetrics(clone: HTMLElement): void {
  clone.style.fontKerning = 'none';
  clone.style.textRendering = 'geometricPrecision';
  clone.style.setProperty('-webkit-font-smoothing', 'antialiased');
  clone.style.boxSizing = 'border-box';
}
