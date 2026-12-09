import dayjs from 'dayjs';
import lodash from 'lodash';

const generateBlockId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return String(Date.now()) + '-' + Math.random().toString(16).slice(2);
};

export const setCookie = (name: string, value: any, days: number) => {
  const expires = dayjs().add(days, 'day').toDate().toUTCString();
  const jsonString = JSON.stringify(value);
  document.cookie = `${name}=${jsonString};expires=${expires};path=/`;
};

export const getCookie = (name: string) => {
  const cookieArr = document.cookie.split(';');

  for (let i = 0; i < cookieArr.length; i++) {
    const cookiePair = cookieArr[i].split('=');

    if (name === cookiePair[0].trim()) {
      try {
        return JSON.parse(cookiePair[1]);
      } catch (e) {
        return null;
      }
    }
  }

  return null;
};

export function instanceOfAPage(object: any) {
  if (object == null) {
    return false;
  }
  return 'attributes' in object ? object.attributes != null : false;
}

export function instanceOfPage(object: any) {
  if (object == null) {
    return false;
  }
  return 'Title' in object;
}

export const indexOfArrayObject = (array: string | any[], key: string, value: any) => {
  if (!Array.isArray(array)) return;
  let index = -1;
  for (let i = 0; i < array.length; i++) {
    const item = array[i];
    if (item[key] == value) {
      index = i;
      break;
    }
  }
  return index;
};

export const correctEmail = (value: string) => {
  if (/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/.test(value)) {
    return true;
  }
  return false;
};

export const checkNumberPhone = (number: string) => {
  if (/^\(?([0-9]{3})\)?[-. ]?([0-9]{3})[-. ]?([0-9]{4})$/.test(number)) {
    return true;
  }
  return false;
};

export const debounce = (callback: any, delay: number | undefined) => {
  return lodash.debounce(callback, delay);
};

export const onScrollBottom = (callBack: (arg0: Event) => void) => {
  window.onscroll = function (event) {
    if (window.innerHeight + window.scrollY > document.body.offsetHeight) {
      callBack(event);
    }
  };
};

export const keyPressOnlyNumber = (evt: any) => {
  const theEvent = evt || window.event;
  let key = theEvent.keyCode || theEvent.which;
  // Handle paste
  if (theEvent.type === 'paste') {
    key = undefined;
  } else {
    key = String.fromCharCode(key);
  }
  const regex = /[0-9]|\./;
  if (!regex.test(key)) {
    theEvent.returnValue = false;
    if (theEvent.preventDefault) theEvent.preventDefault();
  }
};

export const checkValidSpaces = (
  _: any,
  value: string,
  _label: string,
  _message?: string,
  _regex = /^\S.*$/,
) => {
  const lang = 'USA';
  let label = _label;
  if (_label) label = _label.toLowerCase();
  const message =
    _message ||
    (lang == 'USA'
      ? 'Please input your ' + label + '!'
      : 'Vui lòng nhập một ' + label + ' hợp lệ!');
  if (_regex.test(value)) {
    return Promise.resolve();
  }
  if (!value) {
    return Promise.resolve();
  }
  return Promise.reject(message);
};
export function roundToTwo(num: string) {
  return Number.parseFloat(num).toFixed(2);
}

export function getRandomInt(min: number, max: number) {
  min = Math.ceil(min);
  max = Math.floor(max);
  return Math.floor(Math.random() * (max - min) + min); //The maximum is exclusive and the minimum is inclusive
}
export function isValidHttpUrl(string: string | URL) {
  let url;

  try {
    url = new URL(string);
  } catch (_) {
    return false;
  }
  return url.protocol === 'http:' || url.protocol === 'https:';
}

export const spliceArray = (arr: Array<any>, start: number, end: number) => {
  return [...arr].splice(start, end);
};

export const FormatNumber = (money: string, separator = ',') => {
  if (!money) return '0';
  return (money + '').replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1' + separator);
};

export const formatNumberDec = (nStr: string, decSeparate: string, groupSeparate: string) => {
  nStr += '';
  const x = nStr.split(decSeparate);
  let x1 = x[0];
  const x2 = x.length > 1 ? '.' + x[1] : '';
  const rgx = /(\d+)(\d{3})/;
  while (rgx.test(x1)) {
    x1 = x1.replace(rgx, '$1' + groupSeparate + '$2');
  }
  return x1 + x2;
};
// hàm định dạng tiền việt nam

export function formatMoneyVND(num: number | string) {
  if (typeof num == 'number') {
    num = Math.floor(num);
    return `${num.toString().replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1,')} VND`;
  } else if (typeof num == 'string') {
    return `${num.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1,')} VND`;
  }
}

export function formatNumberInput(value: string, separator = ',') {
  value += '';
  const list = value.split('.');
  const prefix = list[0].charAt(0) === '-' ? '-' : '';
  let num = prefix ? list[0].slice(1) : list[0];
  let result = '';
  while (num.length > 3) {
    result = `${separator}${num.slice(-3)}${result}`;
    num = num.slice(0, num.length - 3);
  }
  if (num) {
    result = num + result;
  }
  return `${prefix}${result}${list[1] ? `.${list[1]}` : ''}`;
}

export const toFirstUpperCase = (string: string) => {
  return string.charAt(0).toUpperCase() + string.slice(1);
};
export const toFirstLowerCase = (string: string) => {
  return string.charAt(0).toLowerCase() + string.slice(1);
};

export function getWindowDimensions() {
  const { innerWidth: width, innerHeight: height } = window;
  return {
    width,
    height,
  };
}

export const getEndPath = (path?: string) => {
  if (!path) return [];
  const Arr = path.replace('.png', '').split('/').slice(1);
  return Arr[Arr.length - 1];
};

export const getMobileOS = () => {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) {
    return 'android';
  } else if (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    return 'ios';
  } else if (/MiuiBrowser/i.test(ua)) {
    return 'android';
  }
  return 'desktop';
};

export const cleanAndTransformBlocks = (blocksJSON: any) => {
  if (blocksJSON == null) return [];
  const blocks = JSON.parse(JSON.stringify(blocksJSON));

  const assignIds = (b: any) => {
    b.forEach((block: any) => {
      if (block.id == null) block.id = generateBlockId();
      else console.log(block.id, 'cleanAndTransformBlocks');
      if (block.innerBlocks?.length) {
        assignIds(block.innerBlocks);
      }
    });
  };

  assignIds(blocks);
  return blocks;
};

export function asyncDebounce(func: (...args: any) => Promise<any>, wait: number | undefined) {
  const debounce = lodash.debounce((resolve, reject, args) => {
    func(...args)
      .then(resolve)
      .catch(reject);
  }, wait);
  return (...args: any) =>
    new Promise((resolve, reject) => {
      debounce(resolve, reject, args);
    });
}

export function toObject(param: string, default_value?: any) {
  try {
    return JSON.parse(param, (key, val) => {
      if (param.startsWith('0')) {
        return param;
      }
      return val;
    });
  } catch (e) {
    if (default_value === undefined) {
      return param;
    }
  }
  return default_value;
}

export async function convertImageUrlToFile(imageUrl: string) {
  const response = await fetch(imageUrl);
  const blob = await response.blob();
  const file = new File([blob], 'files.png', { type: 'image/png' });
  return file;
}

export const dynamicColumns = (arr: any[], numRow: number) => {
  const columns: any[] = [];
  const numColumns = Math.ceil(arr.length / numRow);
  for (let i = 0; i < numColumns; i++) {
    columns.push(arr.slice(i * numRow, (i + 1) * numRow));
  }
  return { columns, numColumns };
};

export function base64Decode(input: string) {
  return decodeURIComponent(escape(atob(input)));
}

export function base64Encode(input: string) {
  return btoa(unescape(encodeURIComponent(input)));
}

export function roundToTwoDecimals(num: number) {
  return Math.round(num * 100) / 100;
}
