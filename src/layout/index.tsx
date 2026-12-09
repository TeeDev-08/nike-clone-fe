import { CONFIG } from '@config';
import FloatContact from '@layout/components/FloatContact';
import FooterDesktop from '@layout/components/FooterDesktop';
import HeaderDesktop from '@layout/components/HeaderDesktop';
import HeaderMobile from '@layout/components/HeaderMobile';
import type { PropsWithChildren } from 'react';

import './style.scss';

export interface ILayouts {
  header?: any;
  footer?: any;
  menu?: any[];
  settingPage?: any;
  locales?: any[];
  dataCookie?: any;
}

export interface IDefaultLayoutProps {
  layouts?: ILayouts;
  locale?: string;
}

export default function DefaultLayout(props: PropsWithChildren<IDefaultLayoutProps>) {
  const { layouts, children } = props;

  return (
    <div className="all-page-component" id="all-page-component">
      {layouts?.header ? (
        <>
          <HeaderDesktop
            className="layout-header--desktop"
            data={layouts.header}
            locale={props.locale || CONFIG.DEFAULT_LOCALE}
            locales={layouts?.locales}
            menu={layouts?.menu}
          />
          <HeaderMobile
            className="layout-header--mobile"
            data={layouts.header}
            locales={layouts?.locales}
            menu={layouts?.menu}
          />
        </>
      ) : null}

      {children}

      {layouts?.footer ? (
        <FooterDesktop data={layouts.footer} locale={props.locale || CONFIG.DEFAULT_LOCALE} />
      ) : null}

      <FloatContact data={layouts?.settingPage} />
    </div>
  );
}
