import { withLocalePath } from '@shared/lib/localePath';
import Image from 'next/image';
import Link from 'next/link';
import React from 'react';

import { FooterMedia } from '../../footerData';

interface FooterLogoProps {
  locale: string;
  logo?: FooterMedia | null;
  className?: string;
}

// Server Component — không hook. Chọn logo desktop/mobile do FooterDesktop render cả 2 + CSS.
const FooterLogo: React.FC<FooterLogoProps> = ({ locale, logo, className }) => {
  if (!logo?.url) {
    return null;
  }

  return (
    <Link
      aria-label={logo.alternativeText || logo.name || 'Logo'}
      className={`footer-desktop__logo ${className || ''}`}
      href={withLocalePath('/', locale)}
    >
      <Image
        alt={logo.alternativeText || logo.name || 'Logo'}
        src={logo.url}
        width={logo.width || 154}
        height={logo.height || 150}
        loading="lazy"
      />
    </Link>
  );
};

export default FooterLogo;
