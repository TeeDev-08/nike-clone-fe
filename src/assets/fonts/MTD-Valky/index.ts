import localFont from 'next/font/local';

export const MTDValky = localFont({
  variable: '--font-MTDValky',
  display: 'swap',
  src: [
    {
      path: './MTD-Valky-Bold.otf',
      weight: '700',
      style: 'normal',
    },
    {
      path: './MTD-Valky-Semibold.otf',
      weight: '600',
      style: 'normal',
    },
    {
      path: './MTD-Valky-Regular.otf',
      weight: '400',
      style: 'normal',
    },
    {
      path: './MTD-Valky-Light.otf',
      weight: '300',
      style: 'normal',
    },
  ],
});
