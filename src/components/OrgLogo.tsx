import React, { useEffect, useState } from 'react';
import { hasImageUrlLoaded, markImageUrlLoaded } from '../utils/imageUtils';
import { resolveOrganizationLogoAsset } from '../utils/logic';

interface OrgLogoProps {
  logoUrl?: string | null;
  logoUpdatedAt?: string | null;
  alt?: string;
  className?: string;
  fallbackSrc?: string;
  eager?: boolean;
}

export const OrgLogo: React.FC<OrgLogoProps> = React.memo(({
  logoUrl,
  logoUpdatedAt,
  alt = 'সাউদাস লোগো',
  className = 'w-9 h-9 rounded-xl object-cover shrink-0',
  fallbackSrc = '/icon.svg',
  eager = true,
}) => {
  const { primarySrc, fallbackSrc: safeFallback } = resolveOrganizationLogoAsset(
    { logoUrl, logoUpdatedAt },
    fallbackSrc
  );

  const [failed, setFailed] = useState(false);
  const effectiveSrc = !failed ? primarySrc : safeFallback;
  const [loaded, setLoaded] = useState<boolean>(() => hasImageUrlLoaded(effectiveSrc));

  useEffect(() => {
    setFailed(false);
    setLoaded(hasImageUrlLoaded(primarySrc));
  }, [primarySrc]);

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      onLoad={() => {
        markImageUrlLoaded(effectiveSrc);
        setLoaded(true);
      }}
      onError={() => {
        if (!failed && effectiveSrc !== safeFallback) {
          setFailed(true);
          setLoaded(hasImageUrlLoaded(safeFallback));
        } else {
          setLoaded(true);
        }
      }}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      className={`${className} ${!loaded ? 'animate-pulse bg-slate-200/80' : ''}`}
    />
  );
});

OrgLogo.displayName = 'OrgLogo';
