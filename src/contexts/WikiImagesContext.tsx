import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  getCachedWikiImageDataUrl,
  getWikiImageCacheKey,
  renderWikiImageAssetToDataUrl,
} from '../services/wikiImagesService';
import type { WikiImageAsset } from '../types/wiki';

interface WikiImagesContextValue {
  wikiImages: WikiImageAsset[];
  getImageById: (imageId: string) => WikiImageAsset | undefined;
  getDataUrl: (imageId: string) => string | undefined;
  ensureRendered: (imageId: string) => void;
  onOpenPaintEditor: () => void;
  uploadUser: User | null;
  uploadActorName: string;
  canUploadImages: boolean;
}

const defaultValue: WikiImagesContextValue = {
  wikiImages: [],
  getImageById: () => undefined,
  getDataUrl: () => undefined,
  ensureRendered: () => {},
  onOpenPaintEditor: () => {},
  uploadUser: null,
  uploadActorName: '',
  canUploadImages: false,
};

const WikiImagesContext = createContext<WikiImagesContextValue>(defaultValue);

interface WikiImagesProviderProps {
  wikiImages: WikiImageAsset[];
  onOpenPaintEditor: () => void;
  uploadUser?: User | null;
  uploadActorName?: string;
  canUploadImages?: boolean;
  children: React.ReactNode;
}

export function WikiImagesProvider({
  wikiImages,
  onOpenPaintEditor,
  uploadUser = null,
  uploadActorName = '',
  canUploadImages = false,
  children,
}: WikiImagesProviderProps) {
  const [renderedMap, setRenderedMap] = useState<Record<string, string>>({});

  const byId = useMemo(() => {
    const map = new Map<string, WikiImageAsset>();
    for (const img of wikiImages) {
      map.set(img.imageId, img);
      map.set(img.id, img);
    }
    return map;
  }, [wikiImages]);

  // Seed renderedMap from cache synchronously whenever wikiImages updates
  useEffect(() => {
    setRenderedMap((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const img of wikiImages) {
        const key = getWikiImageCacheKey(img);
        const cached = getCachedWikiImageDataUrl(img);
        if (cached && next[key] !== cached) {
          next[key] = cached;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [wikiImages]);

  const ensureRendered = useCallback(
    (imageId: string) => {
      const asset = byId.get(imageId);
      if (!asset) return;
      const key = getWikiImageCacheKey(asset);
      if (renderedMap[key]) return;
      const cached = getCachedWikiImageDataUrl(asset);
      if (cached) {
        setRenderedMap((prev) => (prev[key] === cached ? prev : { ...prev, [key]: cached }));
        return;
      }
      void renderWikiImageAssetToDataUrl(asset).then((url) => {
        if (!url) return;
        setRenderedMap((prev) => (prev[key] === url ? prev : { ...prev, [key]: url }));
      });
    },
    [byId, renderedMap]
  );

  const getImageById = useCallback((imageId: string) => byId.get(imageId), [byId]);

  const getDataUrl = useCallback(
    (imageId: string) => {
      const asset = byId.get(imageId);
      if (!asset) return undefined;
      const key = getWikiImageCacheKey(asset);
      return renderedMap[key] ?? getCachedWikiImageDataUrl(asset);
    },
    [byId, renderedMap]
  );

  const value = useMemo<WikiImagesContextValue>(
    () => ({
      wikiImages,
      getImageById,
      getDataUrl,
      ensureRendered,
      onOpenPaintEditor,
      uploadUser,
      uploadActorName,
      canUploadImages,
    }),
    [
      wikiImages,
      getImageById,
      getDataUrl,
      ensureRendered,
      onOpenPaintEditor,
      uploadUser,
      uploadActorName,
      canUploadImages,
    ]
  );

  return (
    <WikiImagesContext.Provider value={value}>{children}</WikiImagesContext.Provider>
  );
}

export function useWikiImages(): WikiImagesContextValue {
  return useContext(WikiImagesContext);
}
