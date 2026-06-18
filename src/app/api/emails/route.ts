import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { corsair } from '@/lib/corsair';
import { pool } from '@/lib/db';
import { classifyEmailPriority, classifyEmailPriorityLocal } from '@/lib/priority';

export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get('mailflow_session');
    const tenantId = session?.value;
    if (!tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const folder = req.nextUrl.searchParams.get('folder') || 'inbox';
    const search = req.nextUrl.searchParams.get('search') || '';
    const from = req.nextUrl.searchParams.get('from') || '';
    const to = req.nextUrl.searchParams.get('to') || '';
    const subject = req.nextUrl.searchParams.get('subject') || '';
    const body = req.nextUrl.searchParams.get('body') || '';
    const priority = req.nextUrl.searchParams.get('priority') || '';

    const tenant = corsair.withTenant(tenantId);

    // Handle search query (simple or advanced) via Corsair search API
    if (search || from || to || subject || body || priority) {
      let results: any[] = [];

      if (search) {
        // Simple search: keyword matches in subject, body, or from
        const subResults = await tenant.gmail.db.messages.search({ data: { subject: { contains: search } } });
        const bodyResults = await tenant.gmail.db.messages.search({ data: { body: { contains: search } } });
        const fromResults = await tenant.gmail.db.messages.search({ data: { from: { contains: search } } });
        
        const merged = [...subResults, ...bodyResults, ...fromResults];
        results = Array.from(new Map(merged.map(item => [item.id, item])).values());
      } else {
        // Advanced search: AND criteria
        const dataFilter: any = {};
        if (from) dataFilter.from = { contains: from };
        if (to) dataFilter.to = { contains: to };
        if (subject) dataFilter.subject = { contains: subject };
        if (body) dataFilter.body = { contains: body };
        if (priority && priority !== 'all') dataFilter.priority = priority;

        results = await tenant.gmail.db.messages.search({ data: dataFilter });
      }

      // Sort by date (internalDate DESC)
      results.sort((a: any, b: any) => Number(b.internalDate || 0) - Number(a.internalDate || 0));

      const messages = await Promise.all(
        results.slice(0, 100).map(async (msg: any) => {
          let emailPriority = msg.priority;
          if (!emailPriority) {
            // Instant rule-based priority
            emailPriority = classifyEmailPriorityLocal(msg.subject || '', msg.body || msg.snippet || '');
            // Cache Gemini priority asynchronously
            classifyEmailPriority(msg.subject || '', msg.body || msg.snippet || '').then((apiPriority) => {
              pool.query(
                `UPDATE corsair_entities 
                 SET data = jsonb_set(data, '{priority}', $1::jsonb)
                 WHERE entity_type = 'messages' AND entity_id = $2`,
                [JSON.stringify(apiPriority), msg.id]
              ).catch(e => console.error('Failed to cache priority:', e));
            }).catch(e => console.error('Background priority classification failed:', e));
          }
          return {
            id: msg.id,
            from: msg.from || '',
            subject: msg.subject || '',
            date: msg.createdAt || msg.internalDate || '',
            snippet: msg.snippet || '',
            isRead: !msg.labelIds?.includes('UNREAD'),
            isStarred: msg.labelIds?.includes('STARRED'),
            priority: emailPriority,
          };
        })
      );

      return NextResponse.json({ messages });
    }

    // Default folder listing: load from database
    const accountRow = await pool.query(
      `SELECT id FROM corsair_accounts 
       WHERE tenant_id = $1 
         AND integration_id = (SELECT id FROM corsair_integrations WHERE name = 'gmail' LIMIT 1) 
       LIMIT 1`,
      [tenantId]
    );
    const accountId = accountRow.rows[0]?.id;

    const labelMapping: Record<string, string> = {
      inbox: 'INBOX',
      sent: 'SENT',
      drafts: 'DRAFT',
      starred: 'STARRED',
      trash: 'TRASH',
      spam: 'SPAM',
    };
    const label = labelMapping[folder.toLowerCase()] || 'INBOX';

    let dbResRows: any[] = [];
    if (accountId) {
      const dbRes = await pool.query(
        `SELECT data FROM corsair_entities 
         WHERE account_id = $1 
           AND entity_type = 'messages' 
           AND data->'labelIds' ? $2
         ORDER BY (data->>'internalDate')::bigint DESC 
         LIMIT 100`,
        [accountId, label]
      );
      dbResRows = dbRes.rows;
    }

    if (dbResRows.length === 0) {
      // Fallback: fetch directly from Google API synchronously on empty DB (bypass Corsair list interceptor)
      try {
        await tenant.gmail.api.labels.list({});
      } catch (e) {}
      
      const token = await tenant.gmail.keys.get_access_token();
      if (!token) {
        return NextResponse.json({ error: 'Google Access Token not found' }, { status: 400 });
      }

      const listRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=50&labelIds=${label}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!listRes.ok) {
        return NextResponse.json({ error: 'Failed to list messages from Gmail' }, { status: 500 });
      }

      const list = await listRes.json();
      
      const fallbackMessages = await Promise.all(
        (list.messages || []).map(async (msg: any) => {
          try {
            const detail = await tenant.gmail.api.messages.get({
              id: msg.id,
              format: 'full',
            });
            
            const headers: any[] = detail.payload?.headers || [];
            const get = (name: string) =>
              headers.find((h: any) => 
                h.name.toLowerCase() === name.toLowerCase()
              )?.value || '';
            
            const subjectVal = get('subject');
            const snippetVal = detail.snippet || '';
            
            // Fast rule-based priority
            const emailPriority = classifyEmailPriorityLocal(subjectVal, snippetVal);
            
            // Cache Gemini priority asynchronously
            classifyEmailPriority(subjectVal, snippetVal).then((apiPriority) => {
              pool.query(
                `UPDATE corsair_entities 
                 SET data = jsonb_set(data, '{priority}', $1::jsonb)
                 WHERE entity_type = 'messages' AND entity_id = $2`,
                [JSON.stringify(apiPriority), msg.id]
              ).catch(e => console.error('Failed to cache priority:', e));
            }).catch(e => console.error('Background priority classification failed:', e));

            return {
              id: msg.id,
              from: get('from'),
              subject: subjectVal,
              date: get('date'),
              snippet: snippetVal,
              isRead: !detail.labelIds?.includes('UNREAD'),
              isStarred: detail.labelIds?.includes('STARRED'),
              priority: emailPriority,
            };
          } catch (err) {
            console.error(`Failed to fetch fallback message details for ${msg.id}:`, err);
            return null;
          }
        })
      );
      
      const validMessages = fallbackMessages.filter(Boolean);
      return NextResponse.json({ messages: validMessages });
    }

    // Process cached db messages
    const messages = await Promise.all(
      dbResRows.map(async (row: any) => {
        const msg = row.data;
        let emailPriority = msg.priority;
        if (!emailPriority) {
          // Fast rule-based priority
          emailPriority = classifyEmailPriorityLocal(msg.subject || '', msg.body || msg.snippet || '');
          // Cache Gemini priority asynchronously
          classifyEmailPriority(msg.subject || '', msg.body || msg.snippet || '').then((apiPriority) => {
            pool.query(
              `UPDATE corsair_entities 
               SET data = jsonb_set(data, '{priority}', $1::jsonb)
               WHERE entity_type = 'messages' AND entity_id = $2`,
              [JSON.stringify(apiPriority), msg.id]
            ).catch(e => console.error('Failed to cache priority:', e));
          }).catch(e => console.error('Background priority classification failed:', e));
        }

        return {
          id: msg.id,
          from: msg.from || '',
          subject: msg.subject || '',
          date: msg.createdAt || msg.internalDate || '',
          snippet: msg.snippet || '',
          isRead: !msg.labelIds?.includes('UNREAD'),
          isStarred: msg.labelIds?.includes('STARRED'),
          priority: emailPriority,
        };
      })
    );

    // Background sync to keep database updated with newer/older messages
    const runBackgroundSync = async () => {
      try {
        try {
          await tenant.gmail.api.labels.list({});
        } catch (e) {}
        
        const token = await tenant.gmail.keys.get_access_token();
        if (!token) return;

        const listRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=50&labelIds=${label}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!listRes.ok) return;

        const list = await listRes.json();
        const messagesList = list.messages || [];
        if (messagesList.length === 0) return;

        // 1. Refresh details for the top 10 messages (sync label/read changes)
        const top10 = messagesList.slice(0, 10);
        await Promise.all(
          top10.map(async (msg: any) => {
            try {
              await tenant.gmail.api.messages.get({
                id: msg.id,
                format: 'full',
              });
            } catch (err) {
              console.error(`Failed to refresh message ${msg.id}:`, err);
            }
          })
        );

        // 2. Identify new messages in the top 50 not present in database
        const top50Ids = messagesList.map((m: any) => m.id);
        const existingRes = await pool.query(
          `SELECT entity_id FROM corsair_entities 
           WHERE account_id = $1 AND entity_type = 'messages' AND entity_id = ANY($2)`,
          [accountId, top50Ids]
        );
        const existingIdsSet = new Set(existingRes.rows.map(r => r.entity_id));
        const newMessages = messagesList.filter((m: any) => !existingIdsSet.has(m.id));

        // Sync new messages details
        await Promise.all(
          newMessages.map(async (msg: any) => {
            try {
              await tenant.gmail.api.messages.get({
                id: msg.id,
                format: 'full',
              });
            } catch (err) {
              console.error(`Failed to sync new message ${msg.id}:`, err);
            }
          })
        );
      } catch (err) {
        console.error('Background sync failed:', err);
      }
    };

    // Run background sync without awaiting
    runBackgroundSync().catch(err => console.error('runBackgroundSync error:', err));

    // Deduplicate by message ID to prevent React duplicate key errors in frontend
    const uniqueMessages = Array.from(new Map(messages.map(item => [item.id, item])).values());
    return NextResponse.json({ messages: uniqueMessages });

  } catch (err: any) {
    console.error('Emails GET error:', err);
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
    const { to, subject, body } = await req.json();

    if (!to) {
      return NextResponse.json({ error: 'Recipient is required' }, { status: 400 });
    }

    const emailParts = [
      `To: ${to}`,
      `Subject: ${subject || ''}`,
      'Content-Type: text/html; charset=utf-8',
      'MIME-Version: 1.0',
      '',
      body || '',
    ];
    const email = emailParts.join('\r\n');
    const raw = Buffer.from(email).toString('base64url');

    const result = await tenant.gmail.api.messages.send({
      raw,
    });

    return NextResponse.json({ success: true, result });
  } catch (err: any) {
    console.error('Gmail send error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}