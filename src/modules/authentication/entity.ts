class AuthEntity {
  id?: number;

  documentId: string = '';

  username: string = '';

  email: string | null = null;

  phone: string = '';

  birthday: string | null = null;

  gender: 'male' | 'female' | 'other' | null = null;

  otpChannel: string = '';

  constructor(auth?: any) {
    if (!auth) {
      return;
    }
    Object.assign(this, auth);
  }
}

export default AuthEntity;
