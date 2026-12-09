import { CONFIG } from '@config';
import { logger } from '@core/logger';
import authCookieHttp from '@repository/authCookieHttp';
import { AppError } from '@shared/lib/app-error';
import { NextRequest, NextResponse } from 'next/server';

async function proxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  if (!CONFIG.AUTH_ENABLED) return new NextResponse(null, { status: 404 });

  try {
    const { path } = await params;
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const body = hasBody ? await req.arrayBuffer() : undefined; // đọc toàn bộ body của request và giữ nguyên để tiếp tục forward đi

    const headers = new Headers();
    const contentType = req.headers.get('content-type');
    if (contentType) headers.set('content-type', contentType); // giữ nguyên, gồm cả boundary=... của multipart

    const res = await authCookieHttp.execute(`${path.join('/')}${req.nextUrl.search}`, {
      method: req.method,
      headers,
      body,
    });

    const json = await res.json().catch(() => null);
    if (res.ok) {
      // 204/205 không được có body -> trả 200 kèm envelope để client luôn đọc được { data, message }
      const status = res.status === 204 || res.status === 205 ? 200 : res.status;
      return NextResponse.json({ data: json, message: json?.message ?? 'Success' }, { status });
    }
    const errorMessage =
      (typeof json?.error?.message === 'string' && json.error.message) ||
      (typeof json?.message === 'string' && json.message) ||
      'Request failed';
    logger.error('protectedProxy', errorMessage, {
      method: req.method,
      path: req.nextUrl.pathname,
      status: res.status,
    });
    return NextResponse.json(
      {
        error: {
          status: res.status,
          message: errorMessage,
          details: json,
        },
      },
      { status: res.status },
    );
  } catch (error: unknown) {
    const appError = AppError.fromUnknown(error, 'Proxy request failed');
    logger.error('protectedProxy', appError.message, {
      method: req.method,
      path: req.nextUrl.pathname,
      status: appError.status,
      code: appError.code,
    });
    return NextResponse.json(
      { error: { status: appError.status, message: appError.message, details: appError.details } },
      { status: appError.status },
    );
  }
}

export { proxy as DELETE, proxy as GET, proxy as POST, proxy as PUT };
