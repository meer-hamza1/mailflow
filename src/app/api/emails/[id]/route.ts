import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { corsair } from '@/lib/corsair';
import { pool } from '@/lib/db';

export async function GET(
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

    // Try to fetch from local database first, restricting by user's account_id
    const accountRow = await pool.query(
      `SELECT id FROM corsair_accounts 
       WHERE tenant_id = $1 
         AND integration_id = (SELECT id FROM corsair_integrations WHERE name = 'gmail' LIMIT 1) 
       LIMIT 1`,
      [tenantId]
    );
    const accountId = accountRow.rows[0]?.id;

    let detail: any = null;
    if (accountId) {
      const dbRes = await pool.query(
        `SELECT data FROM corsair_entities 
         WHERE entity_type = 'messages' AND entity_id = $1 AND account_id = $2
         LIMIT 1`,
        [id, accountId]
      );
      if (dbRes.rows.length > 0) {
        const rowData = dbRes.rows[0].data;
        if (rowData && rowData.payload) {
          detail = rowData;
        }
      }
    }

    if (!detail) {
      // Fallback: fetch from Google Gmail API
      const tenant = corsair.withTenant(tenantId);
      detail = await tenant.gmail.api.messages.get({
        id,
        format: 'full',
      });
    }

    const headers: any[] = detail.payload?.headers || [];
    const get = (name: string) =>
      headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    let contentType: 'html' | 'text' = 'text';

    function getBody(payload: any): string {
      if (!payload) return '';
      // Single-part message (no parts array)
      if (payload.body?.data && !payload.parts) {
        if (payload.mimeType === 'text/html') contentType = 'html';
        return Buffer.from(payload.body.data, 'base64url').toString('utf-8');
      }
      if (payload.parts) {
        // Prefer HTML over plain text for rich email rendering
        const htmlPart = payload.parts.find((p: any) => p.mimeType === 'text/html');
        if (htmlPart?.body?.data) {
          contentType = 'html';
          return Buffer.from(htmlPart.body.data, 'base64url').toString('utf-8');
        }
        // Recursively search nested multipart parts (e.g., multipart/alternative inside multipart/mixed)
        for (const part of payload.parts) {
          if (part.parts) {
            const nested = getBody(part);
            if (nested) return nested;
          }
        }
        // Fall back to plain text if no HTML found
        const textPart = payload.parts.find((p: any) => p.mimeType === 'text/plain');
        if (textPart?.body?.data)
          return Buffer.from(textPart.body.data, 'base64url').toString('utf-8');
      }
      return '';
    }

    const body = getBody(detail.payload) || detail.snippet || '';

    return NextResponse.json({
      id,
      from: get('from'),
      to: get('to'),
      subject: get('subject'),
      date: get('date'),
      snippet: detail.snippet || '',
      body,
      contentType,
      isRead: !detail.labelIds?.includes('UNREAD'),
      isStarred: detail.labelIds?.includes('STARRED'),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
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
    const { action } = await req.json();

    let addLabelIds: string[] = [];
    let removeLabelIds: string[] = [];

    switch (action) {
      case 'read':
        removeLabelIds = ['UNREAD'];
        break;
      case 'unread':
        addLabelIds = ['UNREAD'];
        break;
      case 'star':
        addLabelIds = ['STARRED'];
        break;
      case 'unstar':
        removeLabelIds = ['STARRED'];
        break;
      case 'archive':
        removeLabelIds = ['INBOX'];
        break;
      case 'delete':
        addLabelIds = ['TRASH'];
        removeLabelIds = ['INBOX'];
        break;
      default:
        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const result = await tenant.gmail.api.messages.modify({
      id,
      addLabelIds: addLabelIds.length > 0 ? addLabelIds : undefined,
      removeLabelIds: removeLabelIds.length > 0 ? removeLabelIds : undefined,
    });

    return NextResponse.json({ success: true, result });
  } catch (err: any) {
    console.error('Email action error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}