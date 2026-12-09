'use client';

import authenticationPresenter from '@modules/authentication/presenter';
import { UserSelector } from '@modules/authentication/profileStore';
import { useSingleAsync } from '@shared/hook/useAsync';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { withLocalePath } from '@shared/lib/localePath';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useSelector } from 'react-redux';

import { logoutAction } from '../actions';
import './profile.scss';

export default function ProfileClient() {
  const router = useRouter();
  const { locale } = useLocaleRouteInfo();
  const { user } = useSelector(UserSelector);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const info = user as Record<string, unknown> | null | undefined;

  const getProfile = useSingleAsync(authenticationPresenter.getProfile);

  const handleGetProfile = async () => {
    setIsLoadingProfile(true);
    try {
      await getProfile.execute();
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await logoutAction();
    authenticationPresenter.logout();
    router.push(withLocalePath('/login', locale));
  };

  return (
    <div className="profile-test">
      <div className="profile-test__card">
        <div className="profile-test__header">
          <h1 className="profile-test__title">Profile</h1>
          <button className="profile-test__logout" onClick={handleLogout} disabled={isLoggingOut}>
            Log out
          </button>
        </div>

        {info ? (
          <div className="profile-test__info">
            <p className="profile-test__row">
              <b>Username:</b> {(info.username as string) || '-'}
            </p>
            <p className="profile-test__row">
              <b>Email:</b> {(info.email as string) || '-'}
            </p>
            <p className="profile-test__row">
              <b>Phone:</b> {(info.phone as string) || '-'}
            </p>
          </div>
        ) : (
          <p className="profile-test__empty">
            Chưa có dữ liệu, bấm &quot;Get profile&quot; để tải.
          </p>
        )}

        <button
          className="profile-test__btn"
          onClick={handleGetProfile}
          disabled={isLoadingProfile}
        >
          Get profile
        </button>
      </div>
    </div>
  );
}
