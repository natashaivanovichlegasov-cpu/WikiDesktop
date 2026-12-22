import { useEffect } from 'react';
import { useWikiImages } from '../contexts/WikiImagesContext';

interface ShortcutIconGraphicProps {
  customImageId?: string;
  alt?: string;
  className?: string;
  fallback: React.ReactNode;
}

/**
 * Recompiles a custom JSON shortcut icon (wazzima-paint-json/v1) into a cached image URL
 * on demand via WikiImagesContext, falling back gracefully to the default Lucide icon.
 */
export function ShortcutIconGraphic({
  customImageId,
  alt = '',
  className = 'h-full w-full rounded-[10px] object-contain',
  fallback,
}: ShortcutIconGraphicProps) {
  const { getDataUrl, ensureRendered } = useWikiImages();
  const dataUrl = customImageId ? getDataUrl(customImageId) : undefined;

  useEffect(() => {
    if (customImageId && !dataUrl) {
      ensureRendered(customImageId);
    }
  }, [customImageId, dataUrl, ensureRendered]);

  if (customImageId && dataUrl) {
    return (
      <img
        src={dataUrl}
        alt={alt}
        draggable={false}
        referrerPolicy="no-referrer"
        className={className}
      />
    );
  }

  return <>{fallback}</>;
}
