/* eslint-disable import/no-anonymous-default-export */
import viVN from 'antd/lib/locale/vi_VN';

import common from './common';
import Form from './form';
import login from './login';
import register from './register';
import server from './server';

export default {
  ...viVN,
  ...common,
  ...login,
  ...register,
  ...server,
  Form,
};
