'use client';

import { ProgressProvider } from '@bprogress/next/app';
import { CONFIG } from '@config';
import store from '@core/store/redux';
import authenticationPresenter from '@modules/authentication/presenter';
import settingStore from '@modules/setting/settingStore';
import { NextArrow, PrevArrow } from '@shared/components/Icon';
import Telemetry from '@shared/components/Telemetry';
import PersistStore from '@shared/hook/PersistStore';
import ThemeContext from '@shared/hook/ThemeContext';
import { useSingleAsync } from '@shared/hook/useAsync';
import { clearAuthLoading, hasLoggedInCookie } from '@shared/lib/authSession';
import React, { useEffect } from 'react';
import { GoogleReCaptchaProvider } from 'react-google-recaptcha-v3';
import { Provider } from 'react-redux';
import Slider from 'react-slick';

const initStyle: any = {
  colorPrimary: '#FFE0E0',
  colorPrimaryLight: '#dfecffcc',
  colorPrimaryDark: '#FFE0E0',
  colorPrimaryBg: '#F8F4F0',
  colorText: '#696969',
  colorTitle: '#282828',
  colorTitleLight: '#282828',
  colorHeading: '#1a1a1a',
  colorTextSecondary: '#4d4d4d',
  colorLink: '#fff',
  colorBgContainer: '#fff',
  colorBgLayout: '#f5f5f5',
  colorError: '#f00',
  colorTextBase: '#000',
  colorTextLightSolid: '#fff',
  colorTextBlue: '#001db8',
  colorErrorBg: '#ff4d4f',
  colorPrimaryGradient:
    'linear-gradient(184.26deg, rgba(87, 131, 198, 0.8) 32.21%, rgba(87, 131, 198, 0.8) 70.97%)',
  colorWhite: '#fff',
  colorBlack: '#000',
  colorDisableBtn: '#a1a1a1',
};

const SliderType = Slider as any;

export default function Providers({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: string;
}) {
  const getProfile = useSingleAsync(authenticationPresenter.getProfile);

  useEffect(() => {
    SliderType.defaultProps = {
      nextArrow: <NextArrow />,
      prevArrow: <PrevArrow />,
      arrows: true,
    };
  }, []);

  useEffect(() => {
    store.dispatch(settingStore.actions.updateLanguage(locale as any));
  }, [locale]);

  useEffect(() => {
    if (!CONFIG.AUTH_ENABLED) return;
    if (!hasLoggedInCookie()) {
      clearAuthLoading();
      return;
    }
    getProfile
      .execute()
      .catch(() => {})
      .finally(clearAuthLoading);
  }, []);

  const ReCaptchaProvider = GoogleReCaptchaProvider as React.ComponentType<any>;

  return (
    <ProgressProvider height="2px" color="#DA8687" options={{ showSpinner: true }} shallowRouting>
      <Provider store={store}>
        <PersistStore remember={true}>
          <ThemeContext theme={initStyle}>
            <ReCaptchaProvider reCaptchaKey={CONFIG.SITE_KEY}>
              <Telemetry locale={locale} />
              {children}
            </ReCaptchaProvider>
          </ThemeContext>
        </PersistStore>
      </Provider>
    </ProgressProvider>
  );
}
