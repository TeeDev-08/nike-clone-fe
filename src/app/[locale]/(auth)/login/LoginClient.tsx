'use client';

import authenticationPresenter from '@modules/authentication/presenter';
import { useSingleAsync } from '@shared/hook/useAsync';
import { useLocaleRouteInfo } from '@shared/hook/useLocaleRouteInfo';
import { withLocalePath } from '@shared/lib/localePath';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { loginAction } from '../actions';
import './login.scss';

export default function LoginClient() {
  const router = useRouter();
  const { locale } = useLocaleRouteInfo();
  const [loading, setLoading] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getProfile = useSingleAsync(authenticationPresenter.getProfile);

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await loginAction(identifier.trim(), remember);
      if (!result.success) {
        setError(result.message);
        return;
      }

      await getProfile.execute();
      router.push(withLocalePath('/profile', locale));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-test">
      <div className="login-test__card">
        <h1 className="login-test__title">Login</h1>

        <input
          className="login-test__input"
          type="text"
          placeholder="Phone number or email"
          value={identifier}
          onChange={e => setIdentifier(e.target.value)}
          disabled={loading}
        />

        <label className="login-test__remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={e => setRemember(e.target.checked)}
            disabled={loading}
          />
          Remember me
        </label>

        <button
          className="login-test__btn"
          onClick={handleLogin}
          disabled={loading || !identifier.trim()}
        >
          {loading ? 'Logging in...' : 'Login'}
        </button>

        {error && <p className="login-test__error">{error}</p>}
      </div>
    </div>
  );
}
