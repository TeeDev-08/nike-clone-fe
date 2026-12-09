'use client';

import { MessengerIcon, PhoneIcon2, TiktokIcon, YoutubeIcon, ZaloIcon } from '@assets/icon';
import { useDeviceType } from '@shared/hook/useDeviceType';
import { FloatButton, Popover, Typography } from 'antd';
import React, { useMemo, useState } from 'react';
import { Plus, X } from 'react-feather';

import {
  FloatContactItem,
  FloatContactItemType,
  getPhoneHref,
  normalizeFloatContactData,
} from './floatContactData';
import './style.scss';

const { Paragraph } = Typography;

const renderItemIcon = (type: FloatContactItemType) => {
  switch (type) {
    case 'youtube':
      return <YoutubeIcon />;
    case 'messenger':
      return <MessengerIcon />;
    case 'tiktok':
      return <TiktokIcon />;
    case 'zalo':
      return <ZaloIcon />;
    default:
      return null;
  }
};

const FloatContactLink: React.FC<{ item: FloatContactItem }> = ({ item }) => (
  <FloatButton
    aria-label={item.label}
    className="float-contact__button float-contact__item"
    href={item.href}
    icon={renderItemIcon(item.id)}
    target="_blank"
  />
);

interface FloatContactProps {
  data?: any;
}

const FloatContact: React.FC<FloatContactProps> = ({ data }) => {
  const [isOpen, setIsOpen] = useState(false);
  const device = useDeviceType('desktop');
  const isDesktop = device === 'desktop';
  const viewData = useMemo(() => normalizeFloatContactData(data), [data]);
  const phoneHref = useMemo(() => getPhoneHref(viewData.phoneNumber), [viewData.phoneNumber]);
  const hasPhone = Boolean(viewData.phoneNumber && phoneHref);

  if (viewData.items.length === 0 && !hasPhone) {
    return null;
  }

  const phoneButton = hasPhone ? (
    <FloatButton
      aria-label={viewData.phoneLabel}
      className="float-contact__button float-contact__item"
      href={phoneHref}
      icon={<PhoneIcon2 aria-hidden="true" />}
    />
  ) : null;

  return (
    <FloatButton.Group
      aria-label="Lien he nhanh"
      className={`float-contact ${isOpen ? 'is-open' : ''}`}
      closeIcon={<X aria-hidden="true" />}
      icon={<Plus aria-hidden="true" />}
      onOpenChange={setIsOpen}
      open={isOpen}
      placement="top"
      trigger="click"
    >
      {viewData.items.map(item => (
        <FloatContactLink item={item} key={item.id} />
      ))}

      {isDesktop && phoneButton ? (
        <Popover
          content={
            <Paragraph className="float-contact__phone-copy" copyable>
              {viewData.phoneNumber}
            </Paragraph>
          }
          classNames={{ root: 'float-contact__popover' }}
          placement="left"
          trigger={['hover', 'focus']}
        >
          {phoneButton}
        </Popover>
      ) : (
        phoneButton
      )}
    </FloatButton.Group>
  );
};

export default React.memo(FloatContact);
