import { CONFIG } from '@config';
import localeMessages from '@locale/index';
import { LanguageSelector } from '@modules/setting/settingStore';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { setMessageApi } from '@shared/lib/antdMessageBridge';
import { App, ConfigProvider } from 'antd';
import { AliasToken } from 'antd/lib/theme/internal';
import React, { PropsWithChildren } from 'react';
import { IntlProvider } from 'react-intl';
import { useSelector } from 'react-redux';

const AntdMessageBridge: React.FC = () => {
  const { message } = App.useApp();

  React.useEffect(() => {
    setMessageApi(message);
  }, [message]);

  return null;
};

export interface ThemeColors extends Partial<AliasToken> {
  colorPrimaryLight?: string;
  colorTextMain?: string;
  colorTextMainSecondary?: string;
  colorTextBlue?: string;
  colorPrimaryGradient?: string;
  colorBgLogin?: string;
  colorPrimaryDark?: string;
  colorTextSidebar?: string;
}

const ThemeContext: React.FC<
  PropsWithChildren<{ theme?: ThemeColors; isPrivate?: boolean }>
> = props => {
  const language = useSelector(LanguageSelector);
  const { locale } = useLocaleRouteInfo();

  const supportedLocales = React.useMemo(() => Object.keys(localeMessages), []);

  const resolvedLocale = String(language || locale || CONFIG.DEFAULT_LOCALE);
  const intlLocale = supportedLocales.includes(resolvedLocale)
    ? resolvedLocale
    : CONFIG.DEFAULT_LOCALE;

  const memoLangData = React.useMemo(() => {
    return localeMessages[intlLocale] || localeMessages[CONFIG.DEFAULT_LOCALE] || localeMessages.vi;
  }, [intlLocale]);

  return (
    <ConfigProvider
      locale={memoLangData}
      theme={{
        token: props.theme,
      }}
    >
      <App>
        <AntdMessageBridge />
        <IntlProvider locale={intlLocale} messages={memoLangData} onError={() => {}}>
          {props.children}
        </IntlProvider>
      </App>
    </ConfigProvider>
  );
};

export default React.memo(ThemeContext);
