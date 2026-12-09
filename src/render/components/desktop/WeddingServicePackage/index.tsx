'use client';

import { bgWeddingServicePackage } from '@assets/images';
import { useDeviceType } from '@shared/hook/useDeviceType';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { withLocalePath } from '@shared/lib/localePath';
import { Typography } from 'antd';
import Image from 'next/image';
import React from 'react';

import PackageCard from './components/PackageCard';
import './style.scss';
import { normalizeWeddingServicePackageData } from './weddingServicePackageData';

export interface WeddingServicePackageProps {
  data?: any;
  className?: string;
}

const WeddingServicePackage: React.FC<WeddingServicePackageProps> = props => {
  const device = useDeviceType();
  const { locale } = useLocaleRouteInfo();
  const viewData = normalizeWeddingServicePackageData(props?.data);

  return (
    <section className={`wedding-service-package ${props?.className || ''}`}>
      <div
        className="wedding-service-package__decor wedding-service-package__decor--left"
        aria-hidden="true"
      >
        <Image alt="" fill sizes="28vw" src={bgWeddingServicePackage} />
      </div>
      <div
        className="wedding-service-package__decor wedding-service-package__decor--right"
        aria-hidden="true"
      >
        <Image alt="" fill sizes="28vw" src={bgWeddingServicePackage} />
      </div>
      <div className="wedding-service-package__inner">
        <header className="wedding-service-package__heading">
          <Typography.Paragraph
            ellipsis={{ tooltip: true, rows: 1 }}
            className="wedding-service-package__eyebrow"
          >
            {viewData.eyebrow}
          </Typography.Paragraph>
          <Typography.Paragraph
            ellipsis={{ tooltip: true, rows: 1 }}
            className="wedding-service-package__title"
          >
            {viewData.title}
          </Typography.Paragraph>
        </header>

        <div className="wedding-service-package__content">
          <div className="wedding-service-package__cards">
            {viewData.items.map(item => (
              <div className="wedding-service-package__card-wrap" key={item.id}>
                <PackageCard
                  href={item.href ? withLocalePath(item.href, locale) : undefined}
                  item={item}
                />
              </div>
            ))}
          </div>
          <Typography.Paragraph
            ellipsis={{
              tooltip: true,
              rows: device === 'mobile' ? 4 : 2,
            }}
            className="wedding-service-package__description"
          >
            {viewData.description}
          </Typography.Paragraph>
        </div>
      </div>
    </section>
  );
};

export default React.memo(WeddingServicePackage);
