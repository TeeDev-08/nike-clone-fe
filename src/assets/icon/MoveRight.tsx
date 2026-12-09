'use client';

// Client vì @ant-design/icons gọi createContext khi load module (không chạy được ở RSC).
import Icon from '@ant-design/icons';
import React from 'react';

const MoveRightSvg = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M18 16L22 12L18 8M22 12H2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
const MoveRight = (props: any) => <Icon component={MoveRightSvg} {...props} />;
export default MoveRight;
