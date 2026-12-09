import { CONFIG } from '@config';
import authCookieHttp from '@repository/authCookieHttp';
import { NextResponse } from 'next/server';

export async function POST() {
  if (!CONFIG.AUTH_ENABLED) return new NextResponse(null, { status: 404 });

  await authCookieHttp.clearAuthCookies();
  return NextResponse.json({ data: null, message: 'Success' });
}
