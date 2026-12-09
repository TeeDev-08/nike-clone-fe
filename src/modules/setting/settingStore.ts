import { CONFIG } from '@config';
import { Locale } from '@locale/index';
import { RootState } from '@modules';
import { PayloadAction, Selector, createSlice } from '@reduxjs/toolkit';

interface IStore {
  language: string;
  takePicture: boolean;
}

const settingStore = createSlice({
  name: 'settingStore',
  initialState: {
    language: CONFIG.DEFAULT_LOCALE,
    takePicture: false,
  } as IStore,
  reducers: {
    updateLanguage: (state, action: PayloadAction<keyof Locale>) =>
      Object.assign(state, { language: action.payload }),
    takePicture: (state, action: PayloadAction<boolean>) =>
      Object.assign(state, { takePicture: action.payload }),
  },
});

export const LanguageSelector: Selector<RootState, string> = state => {
  return state.settingStore.language;
};

export default settingStore;
