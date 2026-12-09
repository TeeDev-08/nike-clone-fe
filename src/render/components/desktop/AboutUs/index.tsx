// Block ví dụ (example block).
// Luôn dùng next/image (không dùng <img>) để tự động tối ưu định dạng/kích thước, cải thiện performance.
// Block tĩnh (không tương tác) — không thêm 'use client' để giữ block này ở Server Component.

import { flowerAboutUs } from '@assets/images';
import Image from 'next/image';
import React from 'react';

import { normalizeAboutUsData } from './aboutUsData';
import './style.scss';

export interface AboutUsProps {
  data?: Parameters<typeof normalizeAboutUsData>[0];
  className?: string;
}

const AboutUs: React.FC<AboutUsProps> = props => {
  const viewData = normalizeAboutUsData(props?.data);
  const styleClass = viewData.style ? `about-us--${viewData.style}` : '';
  return (

    <section className={`about-us ${styleClass} ${props?.className || ''}`}>
      <div className="about-us__overlay" aria-hidden="true">
        <Image
          alt=""
          src={flowerAboutUs}
          width={418}
          height={551}
          sizes="(max-width: 600px) 20vw, (max-width: 1024px) 30vw, 40vw"
          loading="lazy"
        />
      </div>
      <div className="about-us__inner">
        <div className="about-us__column about-us__column--left">
          <div className="about-us__heading">
            {viewData.eyebrow ? <div className="about-us__eyebrow">{viewData.eyebrow}</div> : null}
            {viewData.title ? (
              <div title={viewData.title} className="about-us__title">
                {viewData.title}
              </div>
            ) : null}
          </div>

          {viewData.image1 ? (
            <div className="about-us__image-box about-us__image-box--banquet">
              <Image
                alt={viewData.image1.alt || 'Image'}
                className="about-us__image"
                height={viewData.image1.height || 625}
                src={viewData.image1.src}
                width={viewData.image1.width || 451}
              />
            </div>
          ) : null}
        </div>

        <div className="about-us__column about-us__column--right">
          {viewData.image2 ? (
            <div className="about-us__image-box about-us__image-box--couple">
              <Image
                alt={viewData.image2.alt || 'Image'}
                className="about-us__image"
                height={viewData.image2.height || 627}
                src={viewData.image2.src}
                width={viewData.image2.width || 533}
              />
            </div>
          ) : null}

          {viewData.description ? (
            <div className="about-us__description" title={viewData.description}>
              {viewData.description}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
};

export default React.memo(AboutUs);
