import { CONFIG } from '@config';
import RenderPageDesktop from '@render/RenderPageDesktop';
import RenderPageMobile from '@render/RenderPageMobile';
import { BlockDTO } from '@shared/types/be-driven';
import React from 'react';

export const getBlockKey = (block: BlockDTO) => {
  const version =
    block?.version ||
    (typeof block?.blockKey === 'string' && block.blockKey.includes('@v') ? undefined : 1);

  if (typeof block?.blockKey === 'string' && block.blockKey.includes('@v')) {
    return block.blockKey;
  }

  if (typeof block?.__component === 'string' && block.__component !== '') {
    return version ? `${block.__component}@v${version}` : block.__component;
  }

  return 'unknown-block';
};

/**
 * Builds the block tree as Server Components. Called from `page.tsx` so static
 * blocks render/stream from the server instead of being pulled into the client
 * bundle by a `'use client'` ancestor. `device` defaults to 'desktop' since the
 * desktop/mobile manifest registries are currently identical (device-specific
 * layout is handled via responsive SCSS within each block, not separate
 * components) — pass an explicit value if that ever changes.
 */
export const renderChildren = (
  blocks: BlockDTO[] | undefined,
  locale: string,
  pageSlug: string,
  device: 'mobile' | 'tablet' | 'desktop' = 'desktop',
): React.ReactNode => {
  if (!Array.isArray(blocks)) {
    return null;
  }

  if (CONFIG.BUILD_UI) {
    console.debug('blocks:', blocks);
  }

  return blocks.map((block, index) => {
    const blockKey = getBlockKey(block);
    const nestedBlocks = Array.isArray(block.blocks) ? block.blocks : [];

    if (device === 'mobile') {
      return (
        <RenderPageMobile
          key={`${blockKey}-${index}`}
          data={block}
          name={blockKey}
          pageSlug={pageSlug}
          locale={locale}
        >
          {renderChildren(nestedBlocks, locale, pageSlug, device)}
        </RenderPageMobile>
      );
    }

    return (
      <RenderPageDesktop
        key={`${blockKey}-${index}`}
        data={block}
        name={blockKey}
        pageSlug={pageSlug}
        locale={locale}
      >
        {renderChildren(nestedBlocks, locale, pageSlug, device)}
      </RenderPageDesktop>
    );
  });
};
