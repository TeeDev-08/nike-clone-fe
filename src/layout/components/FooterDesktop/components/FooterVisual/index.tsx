import Image from 'next/image';
import React from 'react';

import { FooterMedia } from '../../footerData';

interface FooterVisualProps {
  image?: FooterMedia | null;
}

const FooterVisual: React.FC<FooterVisualProps> = ({ image }) => {
  if (!image?.url) {
    return null;
  }

  return (
    <div className="footer-desktop__visual">
      <Image
        alt={image.alternativeText || image.name || 'Image'}
        src={image.url}
        width={image.width || 396}
        height={image.height || 396}
        loading="lazy"
      />
    </div>
  );
};

export default React.memo(FooterVisual);
