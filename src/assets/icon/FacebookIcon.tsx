'use client';

// Client vì @ant-design/icons gọi createContext khi load module (không chạy được ở RSC).
import Icon from '@ant-design/icons';
import React from 'react';

const FacebookSvg = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width={9} height={17} viewBox="0 0 9 17" fill="none">
    <path
      d="M5.01777 5.50362V3.50362C5.01777 3.22629 5.11377 2.98896 5.30577 2.79162C5.49777 2.59429 5.73243 2.49562 6.00977 2.49562H7.01777V-0.000375748H5.01777C4.47377 -0.000375748 3.97243 0.132957 3.51377 0.399624C3.0551 0.666291 2.68977 1.02896 2.41777 1.48762C2.14577 1.94629 2.00977 2.44762 2.00977 2.99162V5.50362H0.00976562V7.99962H2.00977V16.0156H5.01777V7.99962H7.01777L8.00977 5.50362H5.01777Z"
      fill="currentColor"
    />
  </svg>
);
const FacebookIcon = (props: any) => <Icon component={FacebookSvg} {...props} />;
export default FacebookIcon;
