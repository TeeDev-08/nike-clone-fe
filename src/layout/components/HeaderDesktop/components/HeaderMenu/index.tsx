'use client';

import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import type { MenuProps } from 'antd';
import { Menu } from 'antd';
import Link from 'next/link';
import React, { useMemo } from 'react';
import { ChevronDown } from 'react-feather';

import { HeaderMenuItem, getHeaderMenuItemHref, isHeaderMenuItemExternal } from '../../headerData';

// Client vì: antd Menu (dropdown tương tác) + cần pathname để biết menu nào đang active.
// `activeSlug` tự đọc trong đây thay vì nhận từ HeaderDesktop, để HeaderDesktop ở lại Server.
interface HeaderMenuProps {
  menu: HeaderMenuItem[];
  locale: string;
}

const renderLink = (item: HeaderMenuItem, locale: string, className: string) => {
  const href = getHeaderMenuItemHref(item, locale);

  if (!href) {
    return <span className={className}>{item.title}</span>;
  }

  if (isHeaderMenuItemExternal(item)) {
    return (
      <a className={className} href={href} rel="noopener noreferrer" target="_blank">
        {item.title}
      </a>
    );
  }

  return (
    <Link className={className} href={href}>
      {item.title}
    </Link>
  );
};

const HeaderMenu: React.FC<HeaderMenuProps> = ({ menu, locale }) => {
  const { slugSegments } = useLocaleRouteInfo();
  const activeSlug = slugSegments?.[0];

  const items = useMemo<MenuProps['items']>(() => {
    return menu.map(item => {
      const label = (
        <span className="header-menu__label">
          <span>{item.title}</span>
          {item.children.length > 0 && <ChevronDown size={18} />}
        </span>
      );

      if (item.type !== 'WRAPPER' || item.children.length === 0) {
        return {
          key: item?.id,
          label: renderLink(item, locale, 'header-menu__link header-menu__text'),
        };
      }

      return {
        key: item.id,
        label,
        popupClassName: 'header-menu-popup',
        // popupOffset: [0, 40],
        children: item.children.map(child => ({
          key: child.id,
          label: renderLink(child, locale, 'header-menu-popup__link'),
        })),
      };
    });
  }, [locale, menu]);

  return (
    <Menu
      className="header-menu"
      items={items}
      mode="horizontal"
      selectedKeys={activeSlug ? [activeSlug] : []}
      subMenuCloseDelay={0.2}
    />
  );
};

export default React.memo(HeaderMenu);
