import React, { useEffect, useRef } from 'react';

const useBeforeUnload = ({ router, message }: { router: any; message?: string }) => {
  const refLoading = useRef(false);
  useEffect(() => {
    window.onbeforeunload = e => {
      if (refLoading.current) {
        return message || 'Dữ liệu của bạn chưa được thay đổi. Bạn có muốn tiếp tục?';
      }
    };
    return () => {
      window.onbeforeunload = null;
    };
  }, []);

  useEffect(() => {
    const routeChangeStart = () => {
      if (
        !refLoading.current ||
        window.confirm(message || 'Dữ liệu của bạn chưa được thay đổi. Bạn có muốn tiếp tục?')
      ) {
        return;
      }
      router.events.emit('routeChangeError');
      throw 'Error';
    };
    router.events.on('routeChangeStart', routeChangeStart);
    return () => {
      router.events.off('routeChangeStart', routeChangeStart);
    };
  }, [router, message]);

  return refLoading;
};

export default useBeforeUnload;
