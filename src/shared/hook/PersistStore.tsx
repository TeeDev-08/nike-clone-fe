import { CONFIG } from '@config';
import store, { persistor } from '@core/store/redux';
import { removeProfile } from '@modules/authentication/profileStore';
import { PersistGate } from 'redux-persist/integration/react';

interface IPersistStore {
  remember?: boolean;
  children?: React.ReactNode;
}
const PersistStore: React.FC<IPersistStore> = ({ remember, children }) => {
  const handleBeforeLift = () => {
    if (remember === true) {
      return;
    }
    if (remember === false) {
      store.dispatch(removeProfile());
      return;
    }
    const bc = new BroadcastChannel(CONFIG.APP_NAME);
    const checkedRememberInTab = new Promise((resolve, reject) => {
      bc.onmessage = event => {
        if (event.data === 'loaded' && window.sessionStorage.getItem('remember-me')) {
          bc.postMessage(JSON.stringify({ remember: '1' }));
        } else if (JSON.parse(event.data).remember === '1') {
          window.sessionStorage.setItem('remember-me', '1');
          resolve('1');
        } else {
          resolve(undefined);
        }
      };
      if (window.sessionStorage.getItem('remember-me')) {
        bc.postMessage(JSON.stringify({ remember: '1' }));
      } else {
        bc.postMessage('loaded');
      }
      setTimeout(() => {
        resolve(undefined);
      }, 100);
    });

    checkedRememberInTab.then(res => {
      const _remember =
        window.sessionStorage.getItem('remember-me') ||
        window.localStorage.getItem('remember-me') ||
        res;
      // console.debug('file: index.tsx:54  handleBeforeLift  _remember:', _remember);
      if (_remember !== '1') {
        store.dispatch(removeProfile());
      }
    });
  };
  if (!persistor) {
    // SSR: persistor chỉ tồn tại ở browser (xem ghi chú trong core/store/redux.ts). Không có gì
    // để rehydrate trên server nên render thẳng children, bỏ qua PersistGate.
    return <>{children}</>;
  }

  return (
    <PersistGate persistor={persistor} onBeforeLift={handleBeforeLift}>
      {() => children}
    </PersistGate>
  );
};

export default PersistStore;
