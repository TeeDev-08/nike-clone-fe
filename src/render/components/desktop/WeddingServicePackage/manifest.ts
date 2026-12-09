import { IManifest } from '@render/types';
import dynamic from 'next/dynamic';

export const manifestWeddingServicePackage: IManifest = {
  name: 'block.pricing-packages',
  version: 1,
  loader: dynamic(() => import('./index')),
};
