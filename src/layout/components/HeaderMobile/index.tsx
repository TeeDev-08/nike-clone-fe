'use client';

import { IDataHeader } from '@layout/components/HeaderDesktop';
import HeaderLogo from '@layout/components/HeaderDesktop/components/HeaderLogo';
import {
  ILocales,
  normalizeHeaderMenu,
  normalizeLanguages
} from '@layout/components/HeaderDesktop/headerData';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { useAltaIntl } from '@shared/hook/useTranslate';
import React, { Suspense, useMemo, useState } from 'react';

import MobileHeaderActions from './components/MobileHeaderActions';
import MobileMenuDrawer from './components/MobileMenuDrawer';
import MobileSearchDrawer from './components/MobileSearchDrawer';
import './style.scss';

export interface HeaderMobileProps {
  data?: IDataHeader;
  menu?: any[];
  locales?: Array<ILocales>;
  className?: string;
}

const HeaderMobile: React.FC<HeaderMobileProps> = props => {
  const { locale } = useLocaleRouteInfo();
  const { formatMessage } = useAltaIntl();
  const [searchVisible, setSearchVisible] = useState<boolean>(false);
  const [menuVisible, setMenuVisible] = useState<boolean>(false);

  const menu = useMemo(() => {
    return normalizeHeaderMenu(props?.menu);
  }, [props?.menu]);
  const languages = useMemo(() => normalizeLanguages(), []);

  const closeSearch = () => setSearchVisible(false);
  const closeMenu = () => setMenuVisible(false);

  return (
    <>
      <header className={`header-mobile ${props?.className != null ? props?.className : ''}`}>
        <HeaderLogo locale={locale} logo={props.data?.logo} logoMobile={props.data?.logoMobile} />
        <MobileHeaderActions
          callLabel={formatMessage('header.call')}
          menuLabel={formatMessage('header.menu')}
          onOpenMenu={() => setMenuVisible(true)}
          onOpenSearch={() => setSearchVisible(true)}
          linkContact={props?.data?.pageContact?.slug}
          searchLabel={formatMessage('header.search')}
        />
      </header>
      {/* useSearchParams() bên trong MobileSearchDrawer bắt buộc phải nằm trong Suspense để
          generateStaticParams/ISR prerender được — xem chú thích tương tự ở HeaderDesktop. */}
      <Suspense fallback={null}>
        <MobileSearchDrawer
          logo={props.data?.logo}
          logoMobile={props.data?.logoMobile}
          locale={locale}
          onClose={closeSearch}
          open={searchVisible}
          closeLabel={formatMessage('header.close')}
          searchLabel={formatMessage('header.search')}
        />
      </Suspense>
      <MobileMenuDrawer
        closeLabel={formatMessage('header.close')}
        languages={languages}
        locale={locale}
        logo={props.data?.logo}
        logoMobile={props.data?.logoMobile}
        menu={menu}
        onClose={closeMenu}
        open={menuVisible}
      />
    </>
  );
};

export default React.memo(HeaderMobile);
