import { ComponentType } from 'react';

export interface IManifest {
  name: string;
  version?: number;
  loader: ComponentType<any>;
}

export type ManifestRegistry = Record<string, IManifest>;

export const createManifestKey = (name: string, version = 1) => `${name}@v${version}`;

export const buildManifestRegistry = (manifests: IManifest[]): ManifestRegistry => {
  return manifests.reduce<ManifestRegistry>((acc, item) => {
    const key = createManifestKey(item.name, item.version ?? 1);
    acc[key] = item;
    return acc;
  }, {});
};

export const resolveManifestByBlockKey = (
  registry: ManifestRegistry,
  blockKey: string,
): IManifest | undefined => {
  if (registry[blockKey]) {
    return registry[blockKey];
  }

  if (blockKey.includes('@v')) {
    const [baseKey] = blockKey.split('@v');
    return registry[createManifestKey(baseKey, 1)] || registry[baseKey];
  }

  return registry[createManifestKey(blockKey, 1)] || registry[blockKey];
};
