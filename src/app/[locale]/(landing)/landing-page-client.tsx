'use client';

import settingStore, { LanguageSelector } from '@modules/setting/settingStore';
import { usePathname } from 'next/navigation';
import React, { PropsWithChildren, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import './landing-page.scss';

export interface LandingPageClientProps {
  locale: string;
  bgColor?: string;
}

/**
 * Thin client shell around the (server-rendered) block tree: only the concerns
 * that genuinely need the browser live here — syncing the redux locale on
 * mount and resetting scroll on navigation. The block tree itself is built in
 * `page.tsx` (Server Component) and passed in as `children`, so static blocks
 * are not pulled into the client bundle by this wrapper.
 */
const LandingPageClient: React.FC<PropsWithChildren<LandingPageClientProps>> = ({
  children,
  locale,
  bgColor,
}) => {
  const activeLocale = useSelector(LanguageSelector);
  const dispatch = useDispatch();
  const pathname = usePathname();
  const refDiv = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeLocale !== locale) {
      dispatch(settingStore.actions.updateLanguage(locale as any));
    }
  }, [activeLocale, dispatch, locale]);

  useEffect(() => {
    if (refDiv.current) {
      refDiv.current.scrollTo({
        top: 0,
      });
    }
  }, [pathname]);

  return (
    <div className="page-view" ref={refDiv} style={{ backgroundColor: bgColor || '#fff5f5' }}>
      <div className="main-view">{children}</div>
    </div>
  );
};

export default React.memo(LandingPageClient);
