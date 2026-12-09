'use client';

// Client vì @ant-design/icons gọi createContext khi load module (không chạy được ở RSC).
import Icon from '@ant-design/icons';
import React from 'react';

const ArrowRightSvg = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width={50} height={50} viewBox="0 0 50 50" fill="none">
    <path
      d="M37.4994 33.3346L45.8327 25.0013L37.4994 16.668M45.8327 25.0013H4.16602"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
const ArrowRightIcon = (props: any) => <Icon component={ArrowRightSvg} {...props} />;
export default ArrowRightIcon;
