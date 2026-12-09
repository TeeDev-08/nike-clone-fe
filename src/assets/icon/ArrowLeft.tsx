'use client';

// Client vì @ant-design/icons gọi createContext khi load module (không chạy được ở RSC).
import Icon from '@ant-design/icons';

const ArrowLeftSvg = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width={50} height={50} viewBox="0 0 50 50" fill="none">
    <path
      d="M12.4993 33.3346L4.16602 25.0013L12.4993 16.668M4.16602 25.0013H45.8327"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
const ArrowLeftIcon = (props: any) => <Icon component={ArrowLeftSvg} {...props} />;
export default ArrowLeftIcon;
