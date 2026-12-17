import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import {
  buildOrganizationJsonLd,
  resolveRouteSeoMetadata,
  resolveSiteFaviconHref,
  SAUDAS_SITE_NAME,
  SAUDAS_SITE_ORIGIN,
} from '../utils/seo';

function upsertMetaTag(
  selectorAttr: 'name' | 'property',
  attrValue: string,
  content: string
) {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${selectorAttr}="${attrValue}"]`
  );
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(selectorAttr, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertHeadLink(rel: string, href: string, typeAttr?: string) {
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
  if (typeAttr) {
    link.setAttribute('type', typeAttr);
  } else if (rel === 'icon') {
    link.removeAttribute('type');
  }
}

export const SeoHead: React.FC = () => {
  const { pathname } = useLocation();
  const { contactSettings } = useApp();

  useEffect(() => {
    const meta = resolveRouteSeoMetadata(pathname);
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : SAUDAS_SITE_ORIGIN;
    const cleanPath =
      typeof window !== 'undefined' ? window.location.pathname : pathname || '/';
    const canonicalUrl = `${origin}${cleanPath}`;

    const faviconResolved = resolveSiteFaviconHref({
      logoUrl: contactSettings.logoUrl,
      logoUpdatedAt: contactSettings.logoUpdatedAt,
    });
    const iconType = faviconResolved.isCustom ? undefined : 'image/svg+xml';

    document.title = meta.title;
    upsertMetaTag('name', 'description', meta.description);
    upsertMetaTag('name', 'robots', meta.robots);
    upsertHeadLink('canonical', canonicalUrl);
    upsertHeadLink('icon', faviconResolved.faviconHref, iconType);
    upsertHeadLink('apple-touch-icon', faviconResolved.appleTouchIconHref);

    upsertMetaTag('property', 'og:type', meta.ogType);
    upsertMetaTag('property', 'og:title', meta.title);
    upsertMetaTag('property', 'og:description', meta.description);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:site_name', SAUDAS_SITE_NAME);
    upsertMetaTag('property', 'og:locale', 'bn_BD');
    if (faviconResolved.isCustom) {
      upsertMetaTag('property', 'og:image', faviconResolved.faviconHref);
    }

    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', meta.title);
    upsertMetaTag('name', 'twitter:description', meta.description);

    const jsonLd = buildOrganizationJsonLd({
      origin,
      hotlineNumber: contactSettings.hotlineNumber,
      email: contactSettings.email,
      address: contactSettings.centralOfficeAddress,
      facebookUrl: contactSettings.facebookUrl,
      youtubeUrl: contactSettings.youtubeUrl,
      logoUrl: contactSettings.logoUrl,
      logoUpdatedAt: contactSettings.logoUpdatedAt,
    });

    let script = document.head.querySelector<HTMLScriptElement>(
      'script#saudas-org-jsonld'
    );
    if (!script) {
      script = document.createElement('script');
      script.id = 'saudas-org-jsonld';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(jsonLd);
  }, [
    pathname,
    contactSettings.hotlineNumber,
    contactSettings.email,
    contactSettings.centralOfficeAddress,
    contactSettings.facebookUrl,
    contactSettings.youtubeUrl,
    contactSettings.logoUrl,
    contactSettings.logoUpdatedAt,
  ]);

  return null;
};
