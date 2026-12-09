import { CONFIG } from '@config';
import strapiHttp from '@repository/strapiHttp';
import { buildHeaderPopulate } from '@shared/lib/strapi-query';

import { mapHeaderDTO } from './entity';

export const getHeader = async (locale?: string) => {
  return strapiHttp.execute({
    path: '/header',
    params: {
      locale: locale ?? CONFIG.DEFAULT_LOCALE,
      pLevel: 2,
      populate: buildHeaderPopulate(),
    },
    showSuccess: false,
    showError: true,
    convert: response => {
      return mapHeaderDTO(response.data);
    },
  });
};
