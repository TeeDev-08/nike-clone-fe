import localFont from 'next/font/local';

export const Manrope = localFont({
  variable: '--font-manrope',
  display: 'swap',
  src: [
    {
      path: './Manrope-Bold.ttf',
      weight: '700',
      style: 'normal',
    },
    {
      path: './Manrope-SemiBold.ttf',
      weight: '600',
      style: 'normal',
    },
    {
      path: './Manrope-Medium.ttf',
      weight: '500',
      style: 'normal',
    },
    {
      path: './Manrope-Regular.ttf',
      weight: '400',
      style: 'normal',
    },
    {
      path: './Manrope-Light.ttf',
      weight: '300',
      style: 'normal',
    },
  ],
});
