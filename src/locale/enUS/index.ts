/* eslint-disable import/no-anonymous-default-export */
import enUS from 'antd/lib/locale/en_US';

import common from './common';
import server from './server';

export default {
  ...enUS,
  ...common,
  ...server,
};
