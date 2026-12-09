import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { withLocalePath } from '@shared/lib/localePath';
import { Button } from 'antd';
import Link from 'next/link';
import React from 'react';
import { Menu, Phone, Search } from 'react-feather';

interface MobileHeaderActionsProps {
  callLabel: string;
  menuLabel: string;
  linkContact?: string;
  searchLabel: string;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
}

const MobileHeaderActions: React.FC<MobileHeaderActionsProps> = ({
  callLabel,
  menuLabel,
  linkContact,
  searchLabel,
  onOpenMenu,
  onOpenSearch,
}) => {
  const { locale } = useLocaleRouteInfo();
  const href = withLocalePath(`/${linkContact}`, locale);
  return (
    <div className="mobile-header-actions">
      <Button
        aria-label={searchLabel}
        icon={<Search size={24} />}
        onClick={onOpenSearch}
        type="text"
      />
      <Button aria-label={menuLabel} icon={<Menu size={24} />} onClick={onOpenMenu} type="text" />
      {linkContact && (
        <Link aria-label={callLabel} className="mobile-header-actions__call" href={href}>
          <Phone size={16} />
        </Link>
      )}
    </div>
  );
};

export default React.memo(MobileHeaderActions);
