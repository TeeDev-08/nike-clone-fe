import { CONFIG } from '@config';
import strapiHttp from '@repository/strapiHttp';
import { buildFooterPopulate } from '@shared/lib/strapi-query';

import { mapFooterDTO } from './entity';

export const getFooter = async (locale?: string) => {
  return strapiHttp.execute({
    path: '/footer',
    params: {
      locale: locale ?? CONFIG.DEFAULT_LOCALE,
      pLevel: 4,
      populate: buildFooterPopulate(),
    },
    showSuccess: false,
    showError: true,
    convert: response => {
      return mapFooterDTO(response.data);
    },
  });
};
