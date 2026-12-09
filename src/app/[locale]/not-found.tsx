'use client';

import { img_404 } from '@assets/images';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { useAltaIntl } from '@shared/hook/useTranslate';
import { withLocalePath } from '@shared/lib/localePath';
import Image from 'next/image';
import Link from 'next/link';

import './not-found.scss';

export default function LocaleNotFoundPage() {
  const { locale } = useLocaleRouteInfo();
  const { formatMessage } = useAltaIntl();

  return (
    <div className="page-404">
      <div className="page-404_content">
        <div className="page-404_content_logo">
          <Image width={650} height={360} src={img_404} alt="logo2" quality={100} />
        </div>
        <div className="page-404__ops">Oops...</div>
        <div className="page-404__title">{formatMessage('header.404.title')}</div>
        <Link className="page-404__btn" href={withLocalePath('/', locale)}>
          {formatMessage('header.404.btn')}
        </Link>
      </div>
    </div>
  );
}
