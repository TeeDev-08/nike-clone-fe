import { CONFIG } from '@config';
import { NextResponse } from 'next/server';

export function GET() {
  const pages = CONFIG.LOCALES.map(
    locale => `- [${CONFIG.SITE_NAME} (${locale})](${CONFIG.SITE_URL}/${locale})`,
  ).join('\n');

  const content = `# ${CONFIG.SITE_NAME}

> ${CONFIG.SITE_DESCRIPTION}

## Pages

${pages}

## Sitemap

- [Sitemap XML](${CONFIG.SITE_URL}/sitemap.xml)
`;

  return new NextResponse(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
}
