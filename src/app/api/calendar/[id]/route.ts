import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { corsair } from '@/lib/corsair';

function parseExpiresAt(expiresAtStr: string | null): number {
  if (!expiresAtStr) return 0;
  if (/^\d+$/.test(expiresAtStr)) {
    const val = parseInt(expiresAtStr, 10);
    if (expiresAtStr.length === 10) {
      return val;
    } else if (expiresAtStr.length === 13) {
      return Math.floor(val / 1000);
    }
    return val;
  }
  const date = new Date(expiresAtStr);
  const time = date.getTime();
  if (isNaN(time)) return 0;
  return Math.floor(time / 1000);
}

async function getFreshAccessToken(tenant: any, forceRefresh = false): Promise<string> {
  const accessToken = await tenant.googlecalendar.keys.get_access_token();
  const expiresAtStr = await tenant.googlecalendar.keys.get_expires_at();
  
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = parseExpiresAt(expiresAtStr);
  
  // If token is missing, expires in less than 5 minutes, or forceRefresh is true, refresh it
  if (!accessToken || expiresAt < now + 300 || forceRefresh) {
    const refreshToken = await tenant.googlecalendar.keys.get_refresh_token();
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    
    if (!refreshToken || !clientId || !clientSecret) {
      if (forceRefresh) {
        throw new Error('Google Calendar connection expired. Please reconnect your Google account.');
      }
      return accessToken || '';
    }
    
    console.log('[Token Refresh] Access token expired, missing, or force-refresh requested. Refreshing...');
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    
    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      throw new Error(`Failed to refresh Google OAuth token: ${errText}`);
    }
    
    const data = await tokenRes.json();
    if (data.access_token) {
      await tenant.googlecalendar.keys.set_access_token(data.access_token);
      const newExpiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();
      await tenant.googlecalendar.keys.set_expires_at(newExpiresAt);
      console.log('[Token Refresh] Token refreshed successfully.');
      return data.access_token;
    }
  }
  
  return accessToken || '';
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cookieStore = await cookies();
    const session = cookieStore.get('mailflow_session');
    const tenantId = session?.value;
    if (!tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const tenant = corsair.withTenant(tenantId);
    const body = await req.json();

    const { summary, description, location, startDateTime, endDateTime, allDay, attendees, createMeet } = body;

    if (!summary) {
      return NextResponse.json({ error: 'Event title is required' }, { status: 400 });
    }

    const event: any = {
      summary,
      description: description || undefined,
      location: location || undefined,
    };

    if (allDay) {
      event.start = { date: startDateTime.split('T')[0] };
      event.end = { date: endDateTime ? endDateTime.split('T')[0] : startDateTime.split('T')[0] };
    } else {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      event.start = { dateTime: new Date(startDateTime).toISOString(), timeZone };
      event.end = { dateTime: new Date(endDateTime).toISOString(), timeZone };
    }

    if (attendees !== undefined) {
      if (attendees && attendees.length > 0) {
        event.attendees = attendees
          .split(',')
          .map((email: string) => email.trim().replace(/[.,;]+$/, '').trim())
          .filter((email: string) => email && email.includes('@'))
          .map((email: string) => ({ email }));
      } else {
        event.attendees = [];
      }
    }

    let updated: any;
    if (createMeet) {
      let token = await getFreshAccessToken(tenant);
      event.conferenceData = {
        createRequest: {
          requestId: Math.random().toString(36).substring(2),
          conferenceSolutionKey: {
            type: 'hangoutsMeet',
          },
        },
      };

      let res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${id}?conferenceDataVersion=1`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(event),
      });

      if (res.status === 401) {
        console.log('[Calendar API] 401 Unauthorized in updateMeet fetch. Retrying token refresh...');
        token = await getFreshAccessToken(tenant, true);
        res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${id}?conferenceDataVersion=1`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(event),
        });
      }

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Google API error: ${errText}`);
      }
      updated = await res.json();
    } else {
      try {
        updated = await tenant.googlecalendar.api.events.update({
          calendarId: 'primary',
          id,
          event,
        });
      } catch (err: any) {
        if (err.message?.includes('401') || err.message?.toLowerCase().includes('unauthorized') || err.message?.toLowerCase().includes('credential')) {
          console.log('[Calendar API] update failed with 401. Retrying token refresh...');
          await getFreshAccessToken(tenant, true);
          updated = await tenant.googlecalendar.api.events.update({
            calendarId: 'primary',
            id,
            event,
          });
        } else {
          throw err;
        }
      }
    }

    return NextResponse.json({
      success: true,
      event: {
        id: updated.id,
        summary: updated.summary,
        htmlLink: updated.htmlLink,
        hangoutLink: updated.hangoutLink || '',
        start: updated.start,
        end: updated.end,
      },
    });
  } catch (err: any) {
    console.error('Calendar update error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cookieStore = await cookies();
    const session = cookieStore.get('mailflow_session');
    const tenantId = session?.value;
    if (!tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const tenant = corsair.withTenant(tenantId);

    try {
      await tenant.googlecalendar.api.events.delete({
        calendarId: 'primary',
        id,
      });
    } catch (err: any) {
      if (err.message?.includes('401') || err.message?.toLowerCase().includes('unauthorized') || err.message?.toLowerCase().includes('credential')) {
        console.log('[Calendar API] delete failed with 401. Retrying token refresh...');
        await getFreshAccessToken(tenant, true);
        await tenant.googlecalendar.api.events.delete({
          calendarId: 'primary',
          id,
        });
      } else {
        throw err;
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Calendar delete error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
