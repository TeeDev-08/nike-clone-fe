import { CONFIG } from '@config';
import { logger } from '@core/logger';
import { resolveRevalidationPaths } from '@modules/revalidate/revalidatePresenter';
import { StrapiWebhookPayload } from '@modules/revalidate/entity';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Tắt mặc định (STRAPI_WEBHOOK_REVALIDATE_ENABLED=false) — trả 404 để giấu luôn sự tồn tại của endpoint, không
// lộ ra đây là webhook đang chờ config. Xem docs/guidelines/strapi-webhook-revalidate.md.
export async function POST(request: NextRequest) {
  if (!CONFIG.STRAPI_WEBHOOK_REVALIDATE_ENABLED) {
    return NextResponse.json({ revalidated: false, message: 'Not found' }, { status: 404 });
  }
  
  const secret = request.headers.get('x-revalidate-secret');
  if (
    !CONFIG.STRAPI_WEBHOOK_REVALIDATE_SECRET ||
    secret !== CONFIG.STRAPI_WEBHOOK_REVALIDATE_SECRET
  ) {
    logger.error('revalidate', 'Unauthorized webhook call', { secret });
    return NextResponse.json({ revalidated: false, message: 'Unauthorized' }, { status: 401 });
  }
  
  let payload: StrapiWebhookPayload;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ revalidated: false, message: 'Invalid JSON body' }, { status: 400 });
  }
  
  const paths = await resolveRevalidationPaths(payload);
  // console.error(`🐞 ~ paths:`, paths);
  paths.forEach(path => revalidatePath(path));

  logger.info('revalidate', paths.length > 0 ? 'Revalidated' : 'The model is not on the watchlist.', {
    model: payload.uid ?? payload.model,
    event: payload.event,
    paths,
  });

  return NextResponse.json({ revalidated: paths.length > 0, paths });
}
