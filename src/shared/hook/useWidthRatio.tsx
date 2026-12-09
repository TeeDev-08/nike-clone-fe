import { CONFIG } from '@config';
import { useEffect, useState } from 'react';

function useWidthRatio() {
  const [isClient, setIsClient] = useState(false);
  const [ratio, setRatio] = useState<number>(1);

  useEffect(() => {
    let currentWidth = window.innerWidth;
    if (currentWidth > 1920) {
      currentWidth = 1920;
    }

    let _ratio = currentWidth / 1920;
    if (currentWidth > CONFIG.MOBILE_WIDTH && currentWidth <= CONFIG.TABLET_WIDTH) {
      _ratio = currentWidth / 1350;
    } else if (currentWidth <= CONFIG.MOBILE_WIDTH) {
      _ratio = currentWidth / 375;
    }

    setIsClient(true);
    setRatio(_ratio);
  }, []);

  useEffect(() => {
    if (!isClient) {
      return;
    }

    const handleResize = () => {
      let currentWidth = window.innerWidth;
      if (currentWidth > 1920) {
        currentWidth = 1920;
      }
      let _ratio = currentWidth / 1920;
      if (currentWidth > CONFIG.MOBILE_WIDTH && currentWidth <= CONFIG.TABLET_WIDTH) {
        _ratio = currentWidth / 1350;
      } else if (currentWidth <= CONFIG.MOBILE_WIDTH) {
        _ratio = currentWidth / 375;
      }
      setRatio(_ratio);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [isClient]);

  return { ratio };
}

export default useWidthRatio;
