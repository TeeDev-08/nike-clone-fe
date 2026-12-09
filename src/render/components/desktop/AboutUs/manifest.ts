import { IManifest } from '@render/types';
import dynamic from 'next/dynamic';

export const manifestAboutUs: IManifest = {
  name: 'block.intro-us-2',
  version: 1,
  loader: dynamic(() => import('./index')),
};
