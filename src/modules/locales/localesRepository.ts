import strapiHttp from '@repository/strapiHttp';

import { mapLocaleListDTO } from './entity';

export const getLocales = async () => {
  return strapiHttp.execute({
    path: '/i18n/locales',
    showSuccess: false,
    showError: false,
    convert: response => {
      return mapLocaleListDTO(response.data);
    },
  });
};
