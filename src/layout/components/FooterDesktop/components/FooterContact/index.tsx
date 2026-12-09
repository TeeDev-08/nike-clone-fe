'use client';

// Client vì: tiêu đề cần dịch (useAltaIntl) + antd Typography ellipsis có tooltip (tương tác).
import { MapIcon, PhoneIcon } from '@assets/icon';
import { useAltaIntl } from '@shared/hook/useTranslate';
import { Typography } from 'antd';
import React from 'react';
import { MapPin, Phone } from 'react-feather';

interface FooterContactProps {
  addressLines: string;
  phoneHref: string;
  phoneLabel: string;
}

const FooterContact: React.FC<FooterContactProps> = ({ addressLines, phoneHref, phoneLabel }) => {
  const { formatMessage } = useAltaIntl();
  const hasAddress = addressLines?.length > 0;
  const hasPhone = Boolean(phoneHref && phoneLabel);

  if (!hasAddress && !hasPhone) {
    return null;
  }

  return (
    <div className="footer-desktop__contact">
      <h2>{formatMessage('common.footer.contactTitle')}</h2>
      <address>
        {hasAddress && (
          <div className="footer-desktop__contact-row">
            <MapIcon />
            <Typography.Paragraph ellipsis={{ tooltip: true, rows: 2 }}>
              <div dangerouslySetInnerHTML={{ __html: addressLines || '' }} />
            </Typography.Paragraph>
          </div>
        )}
        {hasPhone && (
          <a className="footer-desktop__contact-row" href={phoneHref}>
            <PhoneIcon />
            <span className='footer-desktop__contact-phone'>{phoneLabel}</span>
          </a>
        )}
      </address>
    </div>
  );
};

export default React.memo(FooterContact);
