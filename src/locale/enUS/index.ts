/* eslint-disable import/no-anonymous-default-export */
import enUS from 'antd/lib/locale/en_US';

import common from './common';
import login from './login';
import register from './register';
import server from './server';

export default {
  ...enUS,
  ...common,
  ...login,
  ...register,
  ...server,
};
