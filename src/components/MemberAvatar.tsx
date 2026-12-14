import React, { useEffect, useState } from 'react';
import { applyPhotoCacheBuster, getDefaultAvatarDataUrl } from '../utils/imageUtils';

interface MemberAvatarProps {
  src?: string | null;
  name?: string;
  version?: string | null;
  alt?: string;
  className?: string;
}

export const MemberAvatar: React.FC<MemberAvatarProps> = React.memo(({
  src,
  name = 'সদস্য',
  version,
  alt,
  className = 'w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-slate-100 shrink-0',
}) => {
  const [failed, setFailed] = useState(false);

  const bustedSrc = applyPhotoCacheBuster(src, version);

  useEffect(() => {
    setFailed(false);
  }, [bustedSrc]);

  const displaySrc =
    !failed && bustedSrc ? bustedSrc : getDefaultAvatarDataUrl(name || 'স');

  return (
    <img
      src={displaySrc}
      alt={alt || name || 'সদস্য'}
      onError={() => {
        if (!failed) setFailed(true);
      }}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
    />
  );
});

MemberAvatar.displayName = 'MemberAvatar';
