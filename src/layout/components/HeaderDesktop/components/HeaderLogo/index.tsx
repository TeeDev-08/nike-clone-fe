import { withLocalePath } from '@shared/lib/localePath';
import Image from 'next/image';
import Link from 'next/link';
import React from 'react';

import { HeaderMedia } from '../../headerData';

interface HeaderLogoProps {
  locale: string;
  logo?: HeaderMedia | null;
  logoMobile?: HeaderMedia | null;
  className?: string;
  onClick?: () => void;
}

// Không dùng useDeviceType nữa: render sẵn cả 2 logo, CSS (layout/style.scss) chọn cái nào hiện
// theo viewport thật -> component này chạy được như Server Component.
const LogoLink: React.FC<{
  locale: string;
  media: HeaderMedia;
  className?: string;
  onClick?: () => void;
}> = ({ locale, media, className, onClick }) => (
  <Link
    aria-label={media.alternativeText || media.name || 'Logo'}
    className={`header-logo ${className || ''}`}
    href={withLocalePath('/', locale)}
    onClick={onClick}
  >
    <Image
      alt={media.alternativeText || media.name || 'Logo'}
      src={media.url as string}
      width={media.width || 316}
      height={media.height || 90}
    />
  </Link>
);

const HeaderLogo: React.FC<HeaderLogoProps> = ({
  locale,
  logo,
  logoMobile,
  className,
  onClick,
}) => {
  const desktopMedia = logo;
  const mobileMedia = logoMobile || logo;

  if (!desktopMedia?.url && !mobileMedia?.url) {
    return null;
  }

  return (
    <>
      {desktopMedia?.url ? (
        <LogoLink
          className={`header-logo--desktop ${className || ''}`}
          locale={locale}
          media={desktopMedia}
          onClick={onClick}
        />
      ) : null}
      {mobileMedia?.url ? (
        <LogoLink
          className={`header-logo--mobile ${className || ''}`}
          locale={locale}
          media={mobileMedia}
          onClick={onClick}
        />
      ) : null}
    </>
  );
};

export default HeaderLogo;
