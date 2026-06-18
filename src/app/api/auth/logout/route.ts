import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const response = NextResponse.redirect(`${process.env.NEXT_PUBLIC_BASE_URL}/login`);
  
  // Clear the session cookie
  response.cookies.set('mailflow_session', '', {
    httpOnly: true,
    expires: new Date(0),
    path: '/'
  });

  return response;
}
