export const LOGGED_IN_COOKIE = 'isLoggedIn';

// Thuộc tính trên <html> bật overlay loading bằng CSS thuần (src/styles/auth-loading.scss) — đổi tên phải đổi cả ở đó.
export const AUTH_LOADING_ATTR = 'data-auth-loading';

export const hasLoggedInCookie = () =>
  typeof document !== 'undefined' &&
  document.cookie.split('; ').some(item => item === `${LOGGED_IN_COOKIE}=1`);

export const clearAuthLoading = () => {
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute(AUTH_LOADING_ATTR);
  }
};

export const AUTH_LOADING_SCRIPT = `(function(){try{if(document.cookie.split('; ').indexOf('${LOGGED_IN_COOKIE}=1')!==-1){document.documentElement.setAttribute('${AUTH_LOADING_ATTR}','')}}catch(e){}})();`;
