'use client';

import { useAltaIntl } from '@shared/hook/useTranslate';
import { replaceLocaleInPathname } from '@shared/lib/localePath';
import { Dropdown } from 'antd';
import type { MenuProps } from 'antd';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import React, { useMemo } from 'react';
import { Check } from 'react-feather';

import { normalizeLanguages } from '../../headerData';

// Client vì: Dropdown antd + router/pathname khi đổi ngôn ngữ + label cần dịch.
// `languages`/`ariaLabel` tự tính trong đây để HeaderDesktop ở lại Server.
interface HeaderLanguageProps {
  locale: string;
}

const HeaderLanguage: React.FC<HeaderLanguageProps> = ({ locale }) => {
  const router = useRouter();
  const pathname = usePathname();
  const { formatMessage } = useAltaIntl();
  const languages = useMemo(() => normalizeLanguages(), []);
  const currentLanguage = languages.find(item => item.code === locale) || languages[0];
  const ariaLabel = formatMessage('header.language');

  const items = useMemo<MenuProps['items']>(() => {
    return languages.map(item => ({
      key: item.code,
      label: (
        <span className={`header-language__item ${item.code === locale ? 'is-active' : ''}`}>
          <span className="header-language__item-main">
            <Image alt="" src={item.icon} width={36} height={36} />
            {formatMessage(`common.${item?.shortLabel}`)}
          </span>
          {item.code === locale && <Check size={18} />}
        </span>
      ),
      onClick: () => {
        router.push(replaceLocaleInPathname(pathname, locale, item.code));
      },
    }));
  }, [languages, locale, pathname, router]);

  return (
    <Dropdown
      menu={{ items }}
      placement="bottomRight"
      trigger={['click']}
      align={{ offset: [0, 20] }}
      classNames={{ root: 'header-language-dropdown' }}
    >
      <button aria-label={ariaLabel} className="header-language" type="button">
        <Image
          alt={currentLanguage?.shortLabel || locale}
          src={currentLanguage.icon}
          width={36}
          height={36}
        />
      </button>
    </Dropdown>
  );
};

export default React.memo(HeaderLanguage);
