'use client';

import { CONFIG } from '@config/index';
import appReducer, { RootState } from '@modules/index';
import { type Middleware, configureStore } from '@reduxjs/toolkit';
import type { Selector } from 'react-redux';
import logger from 'redux-logger';
import { PersistConfig, persistReducer, persistStore } from 'redux-persist';
import { createWhitelistFilter } from 'redux-persist-transform-filter';
import storage from 'redux-persist/lib/storage';

const settingStore = createWhitelistFilter('settingStore', ['language']);
const profile = createWhitelistFilter('profile', ['remember']);

const persistConfig: PersistConfig<RootState> = {
  key: CONFIG.APP_NAME,
  storage,
  transforms: [profile, settingStore],
  whitelist: ['profile', 'settingStore'],
};

const persistedReducer = persistReducer(persistConfig, appReducer);

const devMiddlewares: Middleware[] =
  process.env.NODE_ENV === 'development' && typeof window !== 'undefined'
    ? [logger as Middleware]
    : [];

export const store = configureStore({
  reducer: persistedReducer,
  middleware: getDefaultMiddleware =>
    getDefaultMiddleware({
      serializableCheck: false,
    }).concat(devMiddlewares),
});

// redux-persist chỉ có ý nghĩa ở browser (đọc/ghi localStorage). `Providers`/`PersistStore` là
// 'use client' nhưng vẫn được SSR trên server để dựng HTML đầu tiên — nếu persistStore() chạy ở
// đó, nó tự dò storage engine, không thấy `window` nên fallback "noop storage" và log warning
// mỗi request. Vô hại nhưng gây nhiễu log — chỉ khởi tạo persistor khi thực sự ở browser.
export const persistor = typeof window !== 'undefined' ? persistStore(store) : undefined;
export default store;
