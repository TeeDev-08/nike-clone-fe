import UnknownBlock from '@render/components/shared/UnknownBlock';
import { resolveManifestByBlockKey } from '@render/types';
import React, { PropsWithChildren } from 'react';

import { mobileRegistry } from '../manifests';

interface RenderPageMobileProps {
  name: string;
  data?: unknown;
  pageSlug?: string;
  locale?: string;
}

const RenderPageMobile: React.FC<PropsWithChildren<RenderPageMobileProps>> = props => {
  const route = resolveManifestByBlockKey(mobileRegistry, props.name);

  if (!route) {
    return (
      <UnknownBlock
        blockKey={props.name}
        pageSlug={props.pageSlug}
        locale={props.locale}
        device="mobile"
      />
    );
  }

  const Com = route.loader as React.ComponentType<any>;
  return <Com data={props.data as any}>{props.children}</Com>;
};

export default RenderPageMobile;
