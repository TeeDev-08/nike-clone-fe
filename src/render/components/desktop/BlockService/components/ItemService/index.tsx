import { Typography } from 'antd';
import Image from 'next/image';
import React from 'react';

import './style.scss';

export interface ItemServiceProps {
  icon?: React.ReactNode;
  imageUrl?: string;
  title: string;
  description: string;
}

interface ItemServiceComponentProps {
  item: ItemServiceProps;
}

const ItemService: React.FC<ItemServiceComponentProps> = ({ item }) => {
  return (
    <article className="item-service">
      <div className="item-service__icon" aria-hidden={!item.icon && !item.imageUrl}>
        {item.imageUrl ? (
          <Image src={item.imageUrl} alt={item.title || 'Image'} width={68} height={66} />
        ) : (
          item.icon
        )}
      </div>
      <div className="item-service__content">
        <Typography.Paragraph className="item-service__title" ellipsis={{ rows: 1, tooltip: true }}>
          {item.title}
        </Typography.Paragraph>
        <Typography.Paragraph
          className="item-service__description"
          ellipsis={{ rows: 3, tooltip: true }}
        >
          {item.description}
        </Typography.Paragraph>
      </div>
    </article>
  );
};

export default React.memo(ItemService);
