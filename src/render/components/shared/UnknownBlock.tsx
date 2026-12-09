import { logger } from '@core/logger';
import React from 'react';

export interface UnknownBlockProps {
  blockKey: string;
  locale?: string;
  pageSlug?: string;
  device: 'desktop' | 'mobile';
}

const UnknownBlock: React.FC<UnknownBlockProps> = ({ blockKey, locale, pageSlug, device }) => {
  // Logger không còn lọc theo level, mọi log đều hiện. 1 trang có thể có nhiều block chưa khớp
  // manifest nên mỗi lần render sẽ in mỗi block 1 dòng.
  logger.debug('render', 'unknown block', {
    blockKey,
    locale,
    slug: pageSlug,
    device,
  });

  return null;
};

export default React.memo(UnknownBlock);
