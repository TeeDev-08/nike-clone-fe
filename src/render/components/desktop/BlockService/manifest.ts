import { IManifest } from '@render/types';
import dynamic from 'next/dynamic';

export const manifestBlockService: IManifest = {
  name: 'block.combo-box',
  version: 1,
  loader: dynamic(() => import('./index')),
};
