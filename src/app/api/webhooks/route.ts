import { NextRequest, NextResponse } from 'next/server';
import { corsair } from '@/lib/corsair';
import { processWebhook } from 'corsair';
import { pool } from '@/lib/db';
import { classifyEmailPriority } from '@/lib/priority';

export async function POST(req: NextRequest) {
  try {
    const headers: Record<string, string> = {};
    req.headers.forEach((value, key) => {
      headers[key] = value;
    });

    let body: any;
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      body = await req.json();
    } else {
      body = await req.text();
    }

    const url = new URL(req.url);
    const query: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      query[key] = value;
    });

    const result = await processWebhook(corsair, headers, body, query);

    // If it's a Gmail messageReceived webhook event, classify the email priority
    if (
      result.plugin === 'gmail' && 
      (result.action === 'messageChanged' || result.action === 'messageReceived') && 
      result.response
    ) {
      const responseData: any = result.response.data;
      if (responseData && responseData.type === 'messageReceived' && responseData.message) {
        const msg = responseData.message;
        const priority = await classifyEmailPriority(msg.subject || '', msg.body || '');
        
        try {
          await pool.query(
            `UPDATE corsair_entities 
             SET data = jsonb_set(data, '{priority}', $1::jsonb)
             WHERE entity_type = 'messages' AND entity_id = $2`,
            [JSON.stringify(priority), msg.id]
          );
          console.log(`[Webhook] Classified and saved email priority: ${msg.id} -> ${priority}`);
        } catch (dbErr) {
          console.error('[Webhook] Failed to save classified priority to database:', dbErr);
        }
      }
    }

    return NextResponse.json({ success: true, result });
  } catch (err: any) {
    console.error('Webhook processing error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
