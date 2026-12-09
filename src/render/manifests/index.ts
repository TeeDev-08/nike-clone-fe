import { manifestAboutUs } from '@render/components/desktop/AboutUs/manifest';
import { manifestBlockService } from '@render/components/desktop/BlockService/manifest';
import { manifestWeddingServicePackage } from '@render/components/desktop/WeddingServicePackage/manifest';
import { buildManifestRegistry } from '@render/types';

export const componentsDesktop = [
  manifestAboutUs,
  manifestBlockService,
  manifestWeddingServicePackage,
];

export const componentsMobile = [
  manifestAboutUs,
  manifestBlockService,
  manifestWeddingServicePackage,
];

export const desktopRegistry = buildManifestRegistry(componentsDesktop);

export const mobileRegistry = buildManifestRegistry(componentsMobile);
