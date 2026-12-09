import React from 'react';

import FooterContact from './components/FooterContact';
import FooterLogo from './components/FooterLogo';
import FooterRelatedUnits from './components/FooterRelatedUnits';
import FooterSocialLinks from './components/FooterSocialLinks';
import FooterVisual from './components/FooterVisual';
import { normalizeFooterData } from './footerData';
import './style.scss';

export interface IDataFooter {
  attributes?: any;
  id?: number;
}

export interface FooterDesktopProps {
  data?: IDataFooter;
  className?: string;
  locale: string;
}

// Server Component — không hook. `locale` nhận qua prop từ DefaultLayout (thay useLocaleRouteInfo);
// logo desktop/mobile render cả 2, CSS (style.scss) chọn cái nào hiện (thay useDeviceType).
// Chỉ FooterContact/FooterRelatedUnits là Client (cần dịch text qua react-intl).
const FooterDesktop: React.FC<FooterDesktopProps> = ({ data, className, locale }) => {
  const footer = normalizeFooterData(data);

  return (
    <footer className={`footer-desktop ${className || ''}`}>
      <div className="footer-desktop__inner">
        <div className="footer-desktop__brand">
          <FooterLogo
            className="footer-desktop__logo--desktop"
            locale={locale}
            logo={footer.logo}
          />
          <FooterLogo
            className="footer-desktop__logo--mobile"
            locale={locale}
            logo={footer.logoMobile || footer.logo}
          />
        </div>
        <div className="footer-desktop__content">
          <FooterContact
            addressLines={footer.addressLines}
            phoneHref={footer.phoneHref}
            phoneLabel={footer.phoneLabel}
          />
          <FooterSocialLinks links={footer.socialLinks} />
        </div>
        <FooterRelatedUnits locale={locale} units={footer.relatedUnits} />
        <FooterVisual image={footer.visualImage} />
        {footer.copyright && (
          <p title={footer.copyright} className="footer-desktop__copyright">
            {footer.copyright}
          </p>
        )}
      </div>
    </footer>
  );
};

export default FooterDesktop;
