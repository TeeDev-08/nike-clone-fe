declare const window: any;
export const handleReCaptchaVerify = (key: any) => {
  if (window.grecaptcha != undefined) {
    return window.grecaptcha.execute(key, {
      action: 'submit',
    });
  } else {
    return Promise.reject('Google recaptcha null');
  }
};
