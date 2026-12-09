import UnknownBlock from '@render/components/shared/UnknownBlock';
import { resolveManifestByBlockKey } from '@render/types';
import React, { PropsWithChildren } from 'react';

import { desktopRegistry } from '../manifests';

interface RenderPageDesktopProps {
  name: string;
  data?: unknown;
  pageSlug?: string;
  locale?: string;
}

const RenderPageDesktop: React.FC<PropsWithChildren<RenderPageDesktopProps>> = props => {
  const route = resolveManifestByBlockKey(desktopRegistry, props.name);

  if (!route) {
    return (
      <UnknownBlock
        blockKey={props.name}
        pageSlug={props.pageSlug}
        locale={props.locale}
        device="desktop"
      />
    );
  }

  const Com = route.loader as React.ComponentType<any>;
  return <Com data={props.data as any}>{props.children}</Com>;
};

export default RenderPageDesktop;
