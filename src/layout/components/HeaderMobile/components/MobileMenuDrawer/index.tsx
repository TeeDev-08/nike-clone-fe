import { replaceLocaleInPathname } from '@shared/lib/localePath';
import { Button, Collapse, Drawer, Segmented } from 'antd';
import type { CollapseProps } from 'antd';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useMemo } from 'react';
import { ChevronDown, X } from 'react-feather';

import HeaderLogo from '../../../HeaderDesktop/components/HeaderLogo';
import {
  HeaderLanguageOption,
  HeaderMedia,
  HeaderMenuItem,
  getHeaderMenuItemActiveKey,
  getHeaderMenuItemHref,
  isHeaderMenuItemExternal,
} from '../../../HeaderDesktop/headerData';

interface MobileMenuDrawerProps {
  closeLabel: string;
  locale: string;
  languages: HeaderLanguageOption[];
  logo?: HeaderMedia | null;
  logoMobile?: HeaderMedia | null;
  menu: HeaderMenuItem[];
  open: boolean;
  onClose: () => void;
}

const renderMenuLink = (item: HeaderMenuItem, locale: string, onClose: () => void) => {
  const href = getHeaderMenuItemHref(item, locale);

  if (!href) {
    return <span>{item.title}</span>;
  }

  if (isHeaderMenuItemExternal(item)) {
    return (
      <a href={href} rel="noopener noreferrer" target="_blank" onClick={onClose}>
        {item.title}
      </a>
    );
  }

  return (
    <Link href={href} onClick={onClose}>
      {item.title}
    </Link>
  );
};

const MobileMenuDrawer: React.FC<MobileMenuDrawerProps> = ({
  closeLabel,
  locale,
  languages,
  logo,
  logoMobile,
  menu,
  open,
  onClose,
}) => {
  const router = useRouter();
  const pathname = usePathname();

  const items = useMemo<CollapseProps['items']>(() => {
    return menu.map(item => ({
      key: getHeaderMenuItemActiveKey(item),
      label:
        item.type === 'WRAPPER' && item.children.length > 0 ? (
          item.title
        ) : (
          renderMenuLink(item, locale, onClose)
        ),
      children:
        item.type === 'WRAPPER' && item.children.length > 0 ? (
          <div className="mobile-menu-drawer__sub-menu">
            {item.children.map(child => (
              <React.Fragment key={child.id}>
                {renderMenuLink(child, locale, onClose)}
              </React.Fragment>
            ))}
          </div>
        ) : null,
      showArrow: item.type === 'WRAPPER' && item.children.length > 0,
    }));
  }, [locale, menu, onClose]);

  const languageOptions = languages.map(item => ({
    label: item.shortLabel,
    value: item.code,
  }));

  const handleLanguageChange = (nextLocale: string) => {
    onClose();
    router.push(replaceLocaleInPathname(pathname, locale, nextLocale));
  };

  return (
    <Drawer
      className="mobile-menu-drawer"
      closable={false}
      size="100vh"
      onClose={onClose}
      open={open}
      placement="top"
      zIndex={1100}
    >
      <div className="mobile-drawer-header">
        <HeaderLogo locale={locale} logo={logo} logoMobile={logoMobile} onClick={onClose} />
        <Button aria-label={closeLabel} icon={<X size={24} />} onClick={onClose} type="text" />
      </div>
      {items != null && items.length > 0 && (
        <Collapse
          accordion
          ghost
          bordered={false}
          className="mobile-menu-drawer__collapse"
          defaultActiveKey={[menu[0]?.slug || menu[0]?.id || '']}
          expandIcon={({ isActive }) => (
            <ChevronDown className={isActive ? 'is-active' : ''} size={20} />
          )}
          // expandIconPosition="end"
          expandIconPlacement="end"
          items={items}
        />
      )}
      <Segmented
        block
        className="mobile-menu-drawer__language"
        onChange={value => handleLanguageChange(String(value))}
        options={languageOptions}
        value={locale}
      />
    </Drawer>
  );
};

export default React.memo(MobileMenuDrawer);
