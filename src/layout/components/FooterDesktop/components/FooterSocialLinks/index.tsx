import { FacebookIcon, InstagramIcon, TiktokIcon, YoutubeIcon, ZaloIcon } from '@assets/icon';
import React from 'react';
import { Facebook, Instagram, Music, Youtube } from 'react-feather';

import { FooterSocialIconType, FooterSocialLink } from '../../footerData';

interface FooterSocialLinksProps {
  links: FooterSocialLink[];
}

const renderFallbackIcon = (type?: FooterSocialIconType, label?: string) => {
  switch (type) {
    case 'facebook':
      return <FacebookIcon />;
    case 'youtube':
      return <YoutubeIcon className="footer-youtube-icon" />;
    case 'tiktok':
      return <TiktokIcon />;
    case 'instagram':
      return <InstagramIcon />;
    case 'zalo':
      return <ZaloIcon className="footer-zalo-icon" />;
    default:
      return <span className="footer-desktop__social-text">{label?.charAt(0) || '?'}</span>;
  }
};

const FooterSocialLinks: React.FC<FooterSocialLinksProps> = ({ links }) => {
  if (links.length === 0) {
    return null;
  }

  return (
    <div className="footer-desktop__socials" aria-label="Mạng xã hội">
      {links.map(item => (
        <a
          aria-label={item.label}
          className="footer-desktop__social-link"
          href={item.href}
          key={item.id}
          rel="noopener noreferrer"
          target="_blank"
        >
          {renderFallbackIcon(item.iconType, item.label)}
        </a>
      ))}
    </div>
  );
};

export default React.memo(FooterSocialLinks);
