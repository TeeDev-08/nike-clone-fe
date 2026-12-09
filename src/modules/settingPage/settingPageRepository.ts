import { CONFIG } from '@config';
import strapiHttp from '@repository/strapiHttp';

import { mapSettingPageDTO } from './entity';

export const getSettingPage = async (locale?: string) => {
  return strapiHttp.execute({
    path: '/setting-page',
    params: {
      locale: locale ?? CONFIG.DEFAULT_LOCALE,
      pLevel: 2,
    },
    showSuccess: false,
    showError: true,
    convert: response => {
      return mapSettingPageDTO(response.data);
    },
  });
};
