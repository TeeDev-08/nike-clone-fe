import { useAltaIntl } from '@shared/hook/useTranslate';
import { Typography } from 'antd';
import Link from 'next/link';
import React from 'react';

import { WeddingServicePackageItem } from '../../weddingServicePackageData';
import './style.scss';

interface PackageCardProps {
  href?: string;
  item: WeddingServicePackageItem;
}

const PackageCard: React.FC<PackageCardProps> = ({ href, item }) => {
  const { formatMessage } = useAltaIntl();
  const className = item.featured
    ? 'wedding-service-package-card wedding-service-package-card--featured'
    : 'wedding-service-package-card';

  return (
    <article className={className}>
      <Typography.Title
        ellipsis={{ tooltip: true, rows: 1 }}
        className="wedding-service-package-card__title"
      >
        {item?.title || ''}
      </Typography.Title>
      <div className="wedding-service-package-card__body">
        <Typography.Paragraph
          ellipsis={{ tooltip: true, rows: 1 }}
          className="wedding-service-package-card__price"
        >
          {item?.price || ''}
        </Typography.Paragraph>
        <p className="wedding-service-package-card__unit">{item?.unit || ''}</p>
      </div>
      {href ? (
        <Link className="wedding-service-package-card__cta" href={href}>
          {formatMessage('weddingServicePackage.cta')}
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className="wedding-service-package-card__cta wedding-service-package-card__cta--disabled"
        >
          {formatMessage('weddingServicePackage.cta')}
        </span>
      )}
    </article>
  );
};

export default React.memo(PackageCard);
