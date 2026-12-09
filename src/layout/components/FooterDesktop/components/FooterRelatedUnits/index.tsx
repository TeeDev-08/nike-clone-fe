'use client';

import { useAltaIntl } from '@shared/hook/useTranslate';
import { withLocalePath } from '@shared/lib/localePath';
import Link from 'next/link';
import React from 'react';

import { FooterRelatedUnit, isExternalHref } from '../../footerData';

// Client vì: tiêu đề cần dịch (useAltaIntl -> Context react-intl, chỉ chạy ở client).
// Nhận `locale` thay vì hàm `getHref` như trước: FooterDesktop giờ là Server Component, mà
// function không truyền được từ Server xuống Client (không serialize được).
interface FooterRelatedUnitsProps {
  locale: string;
  units: FooterRelatedUnit[];
}

const FooterRelatedUnits: React.FC<FooterRelatedUnitsProps> = ({ locale, units }) => {
  const { formatMessage } = useAltaIntl();

  if (units.length === 0) {
    return null;
  }

  return (
    <nav aria-label={formatMessage('common.footer.unitsTitle')} className="footer-desktop__units">
      <h2>{formatMessage('common.footer.unitsTitle')}</h2>
      <ul>
        {units.map(item => (
          <li key={item.id}>
            {isExternalHref(item.href) ? (
              <a title={item.label} href={item.href} rel="noopener noreferrer" target="_blank">
                {item.label}
              </a>
            ) : (
              <Link title={item.label} href={withLocalePath(item.href || '/', locale)}>
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default React.memo(FooterRelatedUnits);
