import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export async function GET(req: NextRequest) {
  const cookieStore = await cookies();
  const session = cookieStore.get('mailflow_session');
  
  if (!session?.value) {
    return NextResponse.json({ email: null }, { status: 401 });
  }

  return NextResponse.json({ email: session.value });
}
