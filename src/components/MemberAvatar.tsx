import React, { useEffect, useState } from 'react';
import {
  getDefaultAvatarDataUrl,
  hasImageUrlLoaded,
  markImageUrlLoaded,
} from '../utils/imageUtils';
import { resolveMemberPhotoAsset } from '../utils/logic';

interface MemberAvatarProps {
  src?: string | null;
  thumbUrl?: string | null;
  preferThumb?: boolean;
  name?: string;
  version?: string | null;
  alt?: string;
  className?: string;
}

export const MemberAvatar: React.FC<MemberAvatarProps> = React.memo(({
  src,
  thumbUrl,
  preferThumb = true,
  name = 'সদস্য',
  version,
  alt,
  className = 'w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-slate-100 shrink-0',
}) => {
  const [failed, setFailed] = useState(false);

  const { src: resolvedSrc } = resolveMemberPhotoAsset(
    {
      photo: src,
      photoThumbUrl: thumbUrl,
      photoUpdatedAt: version,
    },
    preferThumb
  );

  const displaySrc =
    !failed && resolvedSrc ? resolvedSrc : getDefaultAvatarDataUrl(name || 'স');

  const [loaded, setLoaded] = useState<boolean>(() => hasImageUrlLoaded(displaySrc));

  useEffect(() => {
    setFailed(false);
    setLoaded(hasImageUrlLoaded(resolvedSrc || displaySrc));
  }, [resolvedSrc, displaySrc]);

  return (
    <img
      src={displaySrc}
      alt={alt || name || 'সদস্য'}
      onLoad={() => {
        markImageUrlLoaded(displaySrc);
        setLoaded(true);
      }}
      onError={() => {
        if (!failed) {
          setFailed(true);
        }
        setLoaded(true);
      }}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={`${className} ${!loaded ? 'animate-pulse bg-slate-200' : ''}`}
    />
  );
});

MemberAvatar.displayName = 'MemberAvatar';
