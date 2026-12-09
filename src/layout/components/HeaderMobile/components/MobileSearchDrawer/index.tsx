import { CONFIG } from '@config';
import { HeaderMedia } from '@layout/components/HeaderDesktop/headerData';
import { withLocalePath } from '@shared/lib/localePath';
import { Button, Drawer, Input } from 'antd';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useState } from 'react';
import { Search as SearchIcon, X } from 'react-feather';

import HeaderLogo from '../../../HeaderDesktop/components/HeaderLogo';

interface MobileSearchDrawerProps {
  closeLabel: string;
  locale: string;
  open: boolean;
  searchLabel: string;
  onClose: () => void;
  logo?: HeaderMedia | null;
  logoMobile?: HeaderMedia | null;
}

const MobileSearchDrawer: React.FC<MobileSearchDrawerProps> = ({
  closeLabel,
  logo,
  logoMobile,
  locale,
  open,
  searchLabel,
  onClose,
}) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [keyword, setKeyword] = useState(searchParams?.get('search') || '');

  const submitSearch = () => {
    const params = new URLSearchParams(searchParams?.toString());
    const nextKeyword = keyword.trim();

    if (nextKeyword) {
      params.set(`${CONFIG.SEARCH_PAGE}`, nextKeyword);
    } else {
      params.delete(`${CONFIG.SEARCH_PAGE}`);
    }

    params.delete('page');

    const query = params.toString();
    const searchPath = withLocalePath(CONFIG.SEARCH_PAGE, locale);

    onClose();
    router.push(query ? `${searchPath}?${query}` : searchPath);
  };

  return (
    <Drawer
      open={open}
      closable={false}
      size="auto"
      onClose={onClose}
      placement="top"
      className="mobile-search-drawer"
      maskClassName="mobile-search-drawer-mask"
      rootClassName="mobile-search-drawer-root"
      zIndex={1100}
    >
      <div className="mobile-drawer-header">
        <HeaderLogo locale={locale} onClick={onClose} logo={logo} logoMobile={logoMobile} />
        <Button aria-label={closeLabel} icon={<X size={24} />} onClick={onClose} type="text" />
      </div>
      <div className="mobile-search-drawer__input">
        <Input
          aria-label={searchLabel}
          variant="borderless"
          onChange={event => setKeyword(event.target.value)}
          onPressEnter={submitSearch}
          placeholder={searchLabel}
          suffix={
            <Button
              aria-label={searchLabel}
              icon={<SearchIcon size={22} />}
              onClick={submitSearch}
              type="text"
            />
          }
          value={keyword}
        />
      </div>
    </Drawer>
  );
};

export default React.memo(MobileSearchDrawer);
