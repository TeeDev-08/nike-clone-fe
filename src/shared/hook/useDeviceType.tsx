'use client';

import { CONFIG } from '@config';
import type { DeviceType } from '@shared/types/device';
import React, { createContext, useContext, useEffect, useState } from 'react';
import type { PropsWithChildren } from 'react';

export type { DeviceType } from '@shared/types/device';

// 1 nguồn device duy nhất cho toàn app, thay vì mỗi component tự useState + resize listener.
// `initialDevice` mặc định 'desktop' (không seed từ server bằng userAgent() nữa — đã bỏ, vì gọi
// headers() trong root layout khiến TOÀN BỘ route bên dưới bị ép dynamic, không thể
// generateStaticParams/ISR được nữa; xem docs/guidelines/strapi-cache-fortedigital-plan.md).
// Lần render đầu (trước khi client tự sửa qua resize listener bên dưới) có thể sai thiết bị trong
// khoảnh khắc ngắn — chấp nhận được vì đây chỉ là fallback, không phải đường quyết định UI chính.
//
// LƯU Ý: Context này CHỈ dành cho chỗ thật sự phải rẽ nhánh bằng JS. Việc chọn hiện
// Header/Footer/logo nào là do CSS quyết định (layout/style.scss) — chính xác theo viewport thật,
// không phụ thuộc UA đoán đúng hay sai.
const DeviceContext = createContext<DeviceType | undefined>(undefined);

export const getDeviceTypeByWidth = (width: number): DeviceType => {
  if (width <= CONFIG.MOBILE_WIDTH) {
    return 'mobile';
  }

  if (width <= CONFIG.TABLET_WIDTH) {
    return 'tablet';
  }

  return 'desktop';
};

interface DeviceProviderProps {
  initialDevice?: DeviceType;
}

export const DeviceProvider: React.FC<PropsWithChildren<DeviceProviderProps>> = ({
  children,
  initialDevice = 'desktop',
}) => {
  const [device, setDevice] = useState<DeviceType>(initialDevice);

  useEffect(() => {
    const handleResize = () => {
      setDevice(getDeviceTypeByWidth(window.innerWidth));
    };

    handleResize();

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return <DeviceContext.Provider value={device}>{children}</DeviceContext.Provider>;
};

export const useDeviceType = (fallback: DeviceType = 'desktop') => {
  const device = useContext(DeviceContext);

  if (device == null) {
    return fallback;
  }

  return device;
};
