import { RootState } from '@modules';
import { PayloadAction, Selector, createAction, createSlice } from '@reduxjs/toolkit';

import User from './entity';
import UserEntity from './entity';

export const removeProfile = createAction('authentication/removeProfile');

interface IStore {
  statusLogin?: boolean;
  user?: User;
  listPermissionCode?: Array<string>;
  linkImage?: string;
  remember: boolean;
  installApp?: boolean;
  qrCode?: string;
  listItemMystery?: Array<string>;
}

const profileStore = createSlice({
  name: 'profileStore',
  initialState: {
    statusLogin: false,
    user: null,
    linkImage: '',
    listPermissionCode: [],
    installApp: false,

    remember: false,
    qrCode: undefined,
  } as unknown as IStore,
  reducers: {
    fetchProfile: (state, action: PayloadAction<{ user?: User; listPermissionCode?: string[] }>) =>
      Object.assign(state, {
        user: action.payload.user,
        listPermissionCode: action.payload.listPermissionCode || [],
      }),
    updateProfile: (
      state,
      action: PayloadAction<{
        listPermissionCode?: string[];
        statusLogin?: boolean;
      }>,
    ) => Object.assign(state, action.payload),
    saveImageGroup: (state, action) => {
      return {
        ...state,
        linkImage: action.payload,
      };
    },
    setQrcode: (state, action: PayloadAction<string | undefined>) => {
      state.qrCode = action.payload;
    },
    setInstallApp: (state, action: PayloadAction<boolean>) => {
      state.installApp = action.payload;
    },
    logOut: (state: any) => {
      return {
        ...state,
        statusLogin: false,
        user: null,
        listPermissionCode: [],
        listItemMystery: [],
      };
    },
    pushListItemMystery(state, action: PayloadAction<string>) {
      const listItemMystery = state.listItemMystery || [];
      return {
        ...state,
        listItemMystery: [...listItemMystery, action.payload],
      };
    },
  },
  extraReducers: builder => {
    builder.addCase(removeProfile, (state: any) => {
      return {
        ...state,
        statusLogin: false,
        user: null,
        listPermissionCode: [],
        remember: false,
        listItemMystery: [],
      };
    });
  },
});

interface IUser {
  user?: UserEntity;
  status: boolean;
}
export const QrCodeSelector: Selector<RootState, string | undefined> = state =>
  state.profile.qrCode;

export const UserSelector: Selector<RootState, IUser> = state => {
  return {
    user: state.profile.user,
    status: state.profile.statusLogin || false,
  };
};

export default profileStore;
