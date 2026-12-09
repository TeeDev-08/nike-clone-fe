import { CONFIG } from '@config';
import strapiHttp from '@repository/strapiHttp';

import { mapMenuListDTO } from './entity';

export const getMenus = async (locale?: string) => {
  return strapiHttp.execute({
    path: '/navigation/render/header',
    params: {
      type: 'TREE',
      locale: locale ?? CONFIG.DEFAULT_LOCALE,
    },
    showSuccess: false,
    showError: false,
    convert: response => {
      return mapMenuListDTO(response.data);
    },
  });
};
