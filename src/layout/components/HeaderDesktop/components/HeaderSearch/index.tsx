'use client';

import { CONFIG } from '@config';
import { useAltaIntl } from '@shared/hook/useTranslate';
import { withLocalePath } from '@shared/lib/localePath';
import { Button, Input } from 'antd';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useState } from 'react';
import { Search as SearchIcon } from 'react-feather';

// Client vì: useState ô nhập + router.push khi submit. `placeholder` tự dịch trong đây (useAltaIntl
// cần Context của react-intl -> chỉ chạy được ở client) để HeaderDesktop không phải là Client.
interface HeaderSearchProps {
  locale: string;
  className?: string;
}

const HeaderSearch: React.FC<HeaderSearchProps> = ({ locale, className }) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { formatMessage } = useAltaIntl();
  const placeholder = formatMessage('header.search');
  const [keyword, setKeyword] = useState(searchParams?.get('search') || '');

  const submitSearch = () => {
    const params = new URLSearchParams(searchParams?.toString());
    const nextKeyword = keyword.trim();

    if (nextKeyword) {
      params.set('search', nextKeyword);
    } else {
      params.delete('search');
    }

    params.delete('page');

    const query = params.toString();
    const searchPath = withLocalePath(CONFIG.SEARCH_PAGE, locale);
    router.push(query ? `${searchPath}?${query}` : searchPath);
  };

  return (
    <div className={`header-search ${className || ''}`}>
      <Input
        aria-label={placeholder}
        onChange={event => setKeyword(event.target.value)}
        onPressEnter={submitSearch}
        placeholder={placeholder}
        variant={'borderless'}
        prefix={
          <Button
            aria-label={placeholder}
            className="header-search__submit"
            icon={<SearchIcon size={18} />}
            onClick={submitSearch}
            type="text"
          />
        }
        value={keyword}
      />
    </div>
  );
};

export default React.memo(HeaderSearch);
