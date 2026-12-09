import MoveRight from '@assets/icon/MoveRight';
import { useDeviceType } from '@shared/hook/useDeviceType';
import { Pagination } from 'antd';
import React from 'react';

import './style.scss';

interface MyPaginationProps {
  className?: string;
  current: number;
  pageSize?: number;
  total: number;
  onChange: (page: number, pageSize: number) => void;
}

const MyPagination = ({ current, pageSize, total, className, onChange }: MyPaginationProps) => {
  const device = useDeviceType();
  const renderArrow = (
    current: number,
    type: 'page' | 'prev' | 'next' | 'jump-prev' | 'jump-next',
    originalElement: React.ReactNode,
  ) => {
    if (type === 'prev') {
      return <MoveRight className="my-pagination__arrow my-pagination__arrow--left" />;
    }
    if (type === 'next') {
      return <MoveRight className="my-pagination__arrow" />;
    }

    if (type === 'page') {
      return <a>{current}</a>;
    }
    return originalElement;
  };

  if (total === 0) {
    return <></>;
  }

  return (
    <Pagination
      className={`my-pagination ${className || ''}`}
      current={current}
      pageSize={pageSize}
      total={total}
      onChange={onChange}
      showSizeChanger={false}
      itemRender={renderArrow}
      showLessItems={device === 'mobile'}
    />
  );
};

export default React.memo(MyPagination);
