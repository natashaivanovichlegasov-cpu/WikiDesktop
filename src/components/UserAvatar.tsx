import { useEffect, useMemo } from 'react';
import { useWikiImages } from '../contexts/WikiImagesContext';
import { findUserAvatarAsset } from '../lib/userAvatarJson';

interface UserAvatarProps {
  uid?: string;
  fallbackUrl?: string;
  displayName?: string;
  className?: string;
  textClassName?: string;
}

/**
 * Displays a user's avatar, prioritizing their custom JSON asset (recompiled lazily
 * from wazzima-paint-json/v1 via WikiImagesContext), then fallbackUrl (Google photo),
 * then an initial letter circle.
 */
export function UserAvatar({
  uid,
  fallbackUrl,
  displayName = 'Colaborador',
  className = 'h-10 w-10',
  textClassName = 'text-sm',
}: UserAvatarProps) {
  const { wikiImages, getDataUrl, ensureRendered } = useWikiImages();

  const avatarAsset = useMemo(
    () => findUserAvatarAsset(wikiImages, uid),
    [wikiImages, uid]
  );
  const customDataUrl = avatarAsset ? getDataUrl(avatarAsset.imageId) : undefined;

  useEffect(() => {
    if (avatarAsset && !customDataUrl) {
      ensureRendered(avatarAsset.imageId);
    }
  }, [avatarAsset, customDataUrl, ensureRendered]);

  const resolvedSrc = customDataUrl || fallbackUrl;
  if (resolvedSrc) {
    return (
      <img
        src={resolvedSrc}
        alt={displayName}
        referrerPolicy="no-referrer"
        className={`${className} shrink-0 rounded-full object-cover`}
      />
    );
  }

  return (
    <div
      aria-label={displayName}
      className={`${className} ${textClassName} flex shrink-0 items-center justify-center rounded-full bg-sky-600 font-semibold text-white`}
    >
      {(displayName || 'C').charAt(0).toUpperCase()}
    </div>
  );
}
