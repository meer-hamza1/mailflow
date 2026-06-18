import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { corsair } from '@/lib/corsair';
import { setupCorsair } from 'corsair';

export async function GET(req: NextRequest) {
  try {
    const code = req.nextUrl.searchParams.get('code');

    const redirectUri = `${process.env.NEXT_PUBLIC_BASE_URL}/api/auth/google/callback`;

    console.log('[OAuth Callback] Code:', code);
    console.log('[OAuth Callback] Client ID:', process.env.GOOGLE_CLIENT_ID);
    console.log('[OAuth Callback] Client Secret:', process.env.GOOGLE_CLIENT_SECRET ? 'PRESENT' : 'MISSING');
    console.log('[OAuth Callback] Redirect URI:', redirectUri);

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        code: code!,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
    });

    const tokens = await tokenRes.json();
    console.log('[OAuth Callback] Token Response Status:', tokenRes.status);
    console.log('[OAuth Callback] Token Response Body:', JSON.stringify(tokens, null, 2));

    if (!tokens.access_token) {
      return NextResponse.json({ error: 'Token exchange failed', details: tokens }, { status: 400 });
    }

    // Retrieve user's email to serve as tenant ID
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    
    if (!userInfoRes.ok) {
      return NextResponse.json({ error: 'Failed to retrieve Google user profile info' }, { status: 400 });
    }
    
    const userInfo = await userInfoRes.json();
    const userEmail = userInfo.email;

    if (!userEmail) {
      return NextResponse.json({ error: 'Google user profile does not contain an email address' }, { status: 400 });
    }

    const cookieStore = await cookies();
    const session = cookieStore.get('mailflow_session');
    const loggedInEmail = session?.value;

    const tenantId = loggedInEmail || userEmail;
    const tenant = corsair.withTenant(tenantId);
    
    // Automatically provision database accounts for this tenant and backfill initial metadata
    await setupCorsair(corsair, { tenantId: tenantId, backfill: true });

    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    // Save for Gmail
    await tenant.gmail.keys.set_access_token(tokens.access_token);
    if (tokens.refresh_token) await tenant.gmail.keys.set_refresh_token(tokens.refresh_token);
    await tenant.gmail.keys.set_expires_at(expiresAt);
    await tenant.gmail.keys.set_scope(tokens.scope);

    // Save for Google Calendar
    await tenant.googlecalendar.keys.set_access_token(tokens.access_token);
    if (tokens.refresh_token) await tenant.googlecalendar.keys.set_refresh_token(tokens.refresh_token);
    await tenant.googlecalendar.keys.set_expires_at(expiresAt);
    await tenant.googlecalendar.keys.set_scope(tokens.scope);

    // Redirect and set cookie
    const response = NextResponse.redirect(`${process.env.NEXT_PUBLIC_BASE_URL}/inbox?connected=true`);
    
    response.cookies.set('mailflow_session', tenantId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 1 week
      path: '/'
    });

    return response;
  } catch (err: any) {
    console.error('[OAuth Callback] Server Error:', err);
    return NextResponse.json({ error: 'Internal Server Error', details: err.message, stack: err.stack }, { status: 500 });
  }
}
