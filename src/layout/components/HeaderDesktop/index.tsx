import React, { Suspense } from 'react';

import HeaderContactButton from './components/HeaderContactButton';
import HeaderLanguage from './components/HeaderLanguage';
import HeaderLogo from './components/HeaderLogo';
import HeaderMenu from './components/HeaderMenu';
import HeaderSearch from './components/HeaderSearch';
import { getContactPath, HeaderMedia, ILocales, normalizeHeaderMenu } from './headerData';
import './style.scss';

export interface IDataHeader {
  id?: string | number;
  logo?: HeaderMedia | null;
  logoMobile?: HeaderMedia | null;
  pageContact?: any;
}

export interface HeaderDesktopProps {
  data?: IDataHeader;
  menu?: any[];
  locales?: Array<ILocales>;
  className?: string;
  locale: string;
}

// Server Component: không còn hook nào. `locale` nhận qua prop (DefaultLayout đã có sẵn), còn
// router/pathname/dịch text đã được đẩy xuống đúng leaf cần client (HeaderMenu, HeaderSearch,
// HeaderContactButton, HeaderLanguage). normalizeHeaderMenu/getContactPath là hàm thuần nên chạy
// thẳng ở server, không cần useMemo.
const HeaderDesktop: React.FC<HeaderDesktopProps> = props => {
  const menu = normalizeHeaderMenu(props?.menu);
  const contactPath = getContactPath(props?.data);
  const { locale } = props;

  return (
    <header className={`header-desktop ${props?.className != null ? props?.className : ''}`}>
      <HeaderLogo locale={locale} logo={props.data?.logo} logoMobile={props.data?.logoMobile} />
      <HeaderMenu locale={locale} menu={menu} />
      <div className="header-desktop__actions">
        {/* useSearchParams() bên trong HeaderSearch bắt buộc phải nằm trong Suspense để
            generateStaticParams/ISR prerender được — không có Suspense thì build lỗi thẳng
            ("useSearchParams() should be wrapped in a suspense boundary"), không phải cảnh báo. */}
        <Suspense fallback={null}>
          <HeaderSearch locale={locale} />
        </Suspense>
        {contactPath && <HeaderContactButton contactPath={contactPath} locale={locale} />}
        <HeaderLanguage locale={locale} />
      </div>
    </header>
  );
};

export default HeaderDesktop;
