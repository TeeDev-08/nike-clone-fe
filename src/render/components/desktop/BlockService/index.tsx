import React from 'react';

import ItemService from './components/ItemService';
import './style.scss';

interface BoxImageItem {
  id: number;
  title: string;
  description: string;
  link: string | null;
  image?: {
    url: string;
    width?: number;
    height?: number;
    alternativeText?: string | null;
  };
}

interface BlockServiceProps {
  data?: {
    title?: string;
    boxImage?: BoxImageItem[];
  };
}

const BlockService: React.FC<BlockServiceProps> = ({ data }) => {
  const items = data?.boxImage ?? [];
  const title = data?.title ?? '';

  return (
    <section className="block-service">
      {title && <div className="block-service__title">{title}</div>}
      <div className="block-service__list">
        {items.map(item => (
          <ItemService
            key={item.id}
            item={{
              title: item.title,
              description: item.description,
              imageUrl: item.image?.url,
            }}
          />
        ))}
      </div>
    </section>
  );
};

export default React.memo(BlockService);
