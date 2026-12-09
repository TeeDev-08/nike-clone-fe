import store from '@core/store/redux';

import AuthEntity from './entity';
import profileStore from './profileStore';
import * as authenticationRepository from './repository';

const authenticationPresenter: any = {
  ...authenticationRepository,
};

authenticationPresenter.getProfile = async () => {
  const res: any = await authenticationRepository.getProfile();
  store.dispatch(
    profileStore.actions.fetchProfile({ user: new AuthEntity(res?.data?.data?.user) }),
  );
};

authenticationPresenter.logout = () => {
  store.dispatch(profileStore.actions.logOut());
};

export default authenticationPresenter;
