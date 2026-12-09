'use client';

import { useAltaIntl } from '@shared/hook/useTranslate';
import { withLocalePath } from '@shared/lib/localePath';
import { Button } from 'antd';
import { useRouter } from 'next/navigation';
import React from 'react';

// Client vì: onClick điều hướng (useRouter) + label cần dịch (useAltaIntl). Trước đây
// HeaderDesktop giữ router/handleContact rồi truyền onClick xuống, khiến cả HeaderDesktop phải là
// Client — giờ gói gọn trong đây để HeaderDesktop ở lại Server.
interface HeaderContactButtonProps {
  contactPath: string;
  locale: string;
}

const HeaderContactButton: React.FC<HeaderContactButtonProps> = ({ contactPath, locale }) => {
  const router = useRouter();
  const { formatMessage } = useAltaIntl();

  const handleClick = () => {
    if (contactPath) {
      router.push(withLocalePath(contactPath, locale));
    }
  };

  return (
    <Button className="header-contact-button" onClick={handleClick} type="primary">
      {formatMessage('header.contact')}
    </Button>
  );
};

export default React.memo(HeaderContactButton);
