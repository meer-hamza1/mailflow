import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { corsair } from '@/lib/corsair';
import { pool } from '@/lib/db';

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

export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('mailflow_session');
    const tenantId = session?.value;
    if (!tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const tenant = corsair.withTenant(tenantId);

    const timeMin = req.nextUrl.searchParams.get('timeMin');
    const timeMax = req.nextUrl.searchParams.get('timeMax');

    const now = new Date();
    const defaultMin = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const defaultMax = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate()).toISOString();

    const minStr = timeMin || defaultMin;
    const maxStr = timeMax || defaultMax;

    // Try to get account ID for googlecalendar integration
    const accountRow = await pool.query(
      `SELECT id FROM corsair_accounts 
       WHERE tenant_id = $1 
         AND integration_id = (SELECT id FROM corsair_integrations WHERE name = 'googlecalendar' LIMIT 1) 
       LIMIT 1`,
      [tenantId]
    );
    const accountId = accountRow.rows[0]?.id;

    let dbResRows: any[] = [];
    if (accountId) {
      const dbRes = await pool.query(
        `SELECT data FROM corsair_entities 
         WHERE account_id = $1 
           AND entity_type = 'events'
         ORDER BY COALESCE(data->'start'->>'dateTime', data->'start'->>'date') ASC`,
        [accountId]
      );
      dbResRows = dbRes.rows;
    }

    let rawEvents: any[] = [];

    if (dbResRows.length > 0) {
      // Map data from database rows and filter by time range
      rawEvents = dbResRows.map(row => row.data).filter((event: any) => {
        const start = event.start?.dateTime || event.start?.date || '';
        const end = event.end?.dateTime || event.end?.date || '';
        if (!start || !end) return false;
        return end >= minStr && start <= maxStr;
      });
    } else {
      // Fallback: Fetch directly from Google Calendar API
      let result;
      try {
        result = await tenant.googlecalendar.api.events.getMany({
          calendarId: 'primary',
          timeMin: minStr,
          timeMax: maxStr,
          singleEvents: true,
          orderBy: 'startTime',
          maxResults: 100,
        });
      } catch (err: any) {
        if (err.message?.includes('401') || err.message?.toLowerCase().includes('unauthorized') || err.message?.toLowerCase().includes('credential')) {
          console.log('[Calendar API] getMany failed with 401. Retrying token refresh...');
          await getFreshAccessToken(tenant, true);
          result = await tenant.googlecalendar.api.events.getMany({
            calendarId: 'primary',
            timeMin: minStr,
            timeMax: maxStr,
            singleEvents: true,
            orderBy: 'startTime',
            maxResults: 100,
          });
        } else {
          throw err;
        }
      }
      rawEvents = result.items || [];
    }

    const events = rawEvents.map((event: any) => ({
      id: event.id,
      summary: event.summary || '(No title)',
      description: event.description || '',
      location: event.location || '',
      start: event.start,
      end: event.end,
      status: event.status || 'confirmed',
      htmlLink: event.htmlLink || '',
      hangoutLink: event.hangoutLink || '',
      attendees: event.attendees || [],
      organizer: event.organizer,
      colorId: event.colorId,
      eventType: event.eventType || 'default',
    }));

    return NextResponse.json({ events });
  } catch (err: any) {
    console.error('Calendar API error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}


export async function POST(req: NextRequest) {
  try {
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

    if (attendees && attendees.length > 0) {
      event.attendees = attendees
        .split(',')
        .map((email: string) => email.trim().replace(/[.,;]+$/, '').trim())
        .filter((email: string) => email && email.includes('@'))
        .map((email: string) => ({ email }));
    }

    let created: any;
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

      let res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(event),
      });

      if (res.status === 401) {
        console.log('[Calendar API] 401 Unauthorized in createMeet fetch. Retrying token refresh...');
        token = await getFreshAccessToken(tenant, true);
        res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1', {
          method: 'POST',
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
      created = await res.json();
    } else {
      try {
        created = await tenant.googlecalendar.api.events.create({
          calendarId: 'primary',
          event,
        });
      } catch (err: any) {
        if (err.message?.includes('401') || err.message?.toLowerCase().includes('unauthorized') || err.message?.toLowerCase().includes('credential')) {
          console.log('[Calendar API] create failed with 401. Retrying token refresh...');
          await getFreshAccessToken(tenant, true);
          created = await tenant.googlecalendar.api.events.create({
            calendarId: 'primary',
            event,
          });
        } else {
          throw err;
        }
      }
    }

    // Upsert into local database for instant consistency
    try {
      const accountRow = await pool.query(
        `SELECT id FROM corsair_accounts 
         WHERE tenant_id = $1 
           AND integration_id = (SELECT id FROM corsair_integrations WHERE name = 'googlecalendar' LIMIT 1) 
         LIMIT 1`,
        [tenantId]
      );
      const accountId = accountRow.rows[0]?.id;

      if (accountId) {
        const existing = await pool.query(
          `SELECT id FROM corsair_entities WHERE account_id = $1 AND entity_type = 'events' AND entity_id = $2 LIMIT 1`,
          [accountId, created.id]
        );

        if (existing.rows.length > 0) {
          await pool.query(
            `UPDATE corsair_entities SET data = $1::jsonb, updated_at = NOW() WHERE id = $2`,
            [JSON.stringify(created), existing.rows[0].id]
          );
        } else {
          const newId = crypto.randomUUID();
          await pool.query(
            `INSERT INTO corsair_entities (id, account_id, entity_id, entity_type, version, data)
             VALUES ($1, $2, $3, 'events', '1.0.0', $4::jsonb)`,
            [newId, accountId, created.id, JSON.stringify(created)]
          );
        }
      }
    } catch (dbErr) {
      console.error('[Calendar API] Failed to cache created event in DB:', dbErr);
    }

    return NextResponse.json({
      success: true,
      event: {
        id: created.id,
        summary: created.summary,
        htmlLink: created.htmlLink,
        hangoutLink: created.hangoutLink || '',
        start: created.start,
        end: created.end,
      },
    });
  } catch (err: any) {
    console.error('Calendar create error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
