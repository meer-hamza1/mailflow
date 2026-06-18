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

function cleanPromptTypos(text: string): string {
  let cleaned = text;
  
  // Fix common run-together typos with email domains and relative time words
  cleaned = cleaned.replace(/@gmailcom\b/g, '@gmail.com');
  cleaned = cleaned.replace(/@gmailcomtoday\b/g, '@gmail.com today');
  cleaned = cleaned.replace(/@gmail\.comtoday\b/g, '@gmail.com today');
  cleaned = cleaned.replace(/@gmailcomtomorrow\b/g, '@gmail.com tomorrow');
  cleaned = cleaned.replace(/@gmail\.comtomorrow\b/g, '@gmail.com tomorrow');

  // General fallback for missing dots before standard TLDs followed by common keywords
  cleaned = cleaned.replace(/@([a-zA-Z0-9.-]+)(com|net|org)(today|tomorrow|at|on|in|from|to)?\b/gi, (match, domain, tld, nextWord) => {
    let cleanDomain = domain;
    if (cleanDomain.endsWith('.')) {
      cleanDomain = cleanDomain.slice(0, -1);
    }
    let result = `@${cleanDomain}.${tld}`;
    if (nextWord) {
      result += ` ${nextWord}`;
    }
    return result;
  });

  return cleaned;
}

function getNowInTimezone(timeZone: string): Date {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false
  });
  const parts = formatter.formatToParts(new Date());
  
  const getPart = (type: string) => {
    const part = parts.find(p => p.type === type);
    return part ? parseInt(part.value, 10) : 0;
  };
  
  return new Date(getPart('year'), getPart('month') - 1, getPart('day'), getPart('hour'), getPart('minute'), getPart('second'));
}

function formatTimezoneNaive(d: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function cleanRecipientList(rec: string | undefined): string {
  if (!rec) return '';
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = rec.match(emailRegex) || [];
  return emails.map(e => e.trim()).join(', ');
}

function parseDateTime(text: string, now: Date): Date {
  let targetDate = new Date(now);

  // Strip email addresses first to avoid matching numbers inside them (e.g. sayedmeerhamza01@gmail.com)
  const cleanText = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '');
  const lowerText = cleanText.toLowerCase();

  // 1. Parse Day
  let daysToAdd = 0;
  let isWeekdaySpecified = false;

  if (lowerText.includes('tomorrow')) {
    daysToAdd = 1;
  } else if (lowerText.includes('today')) {
    daysToAdd = 0;
  } else {
    // Check for days of week
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    let foundDayIndex = -1;
    for (let i = 0; i < days.length; i++) {
      if (lowerText.includes(days[i])) {
        foundDayIndex = i;
        break;
      }
    }

    if (foundDayIndex !== -1) {
      isWeekdaySpecified = true;
      const currentDayIndex = now.getDay();
      daysToAdd = foundDayIndex - currentDayIndex;
      if (daysToAdd < 0) {
        daysToAdd += 7; // Next week's day
      }
      if (lowerText.includes('next ' + days[foundDayIndex]) && daysToAdd < 7) {
        daysToAdd += 7;
      }
    }
  }

  targetDate.setDate(now.getDate() + daysToAdd);

  // 2. Parse Time (e.g. 9 am, 10:30 pm, 2 pm)
  const timeRegex = /(\d+)(?::(\d+))?\s*(am|pm)?/i;
  const match = lowerText.match(timeRegex);
  if (match) {
    let hours = parseInt(match[1], 10);
    const minutes = match[2] ? parseInt(match[2], 10) : 0;
    const ampm = match[3];

    if (ampm) {
      if (ampm.toLowerCase() === 'pm' && hours < 12) {
        hours += 12;
      } else if (ampm.toLowerCase() === 'am' && hours === 12) {
        hours = 0;
      }
    }
    targetDate.setHours(hours, minutes, 0, 0);
  } else {
    targetDate.setHours(9, 0, 0, 0);
  }

  // 3. If weekday is today but target time has already passed, reschedule to next week
  if (isWeekdaySpecified && daysToAdd === 0 && targetDate.getTime() < now.getTime()) {
    targetDate.setDate(targetDate.getDate() + 7);
  }

  return targetDate;
}

interface Action {
  type: 'email' | 'calendar';
  recipient?: string;
  subject?: string;
  body?: string;
  summary?: string;
  description?: string;
  startDateTime?: string;
  endDateTime?: string;
  createMeet?: boolean;
}

interface LLMResponse {
  actions: Action[];
  queryType?: 'calendar' | 'none';
  explanation: string;
}

export async function POST(req: NextRequest) {
  try {
    const { prompt } = await req.json();

    if (!prompt) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const cleanedPrompt = cleanPromptTypos(prompt);

    const cookieStore = await cookies();
    const session = cookieStore.get('mailflow_session');
    const tenantId = session?.value;
    if (!tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const tenant = corsair.withTenant(tenantId);
    const logs: string[] = [];
    const actionsExecuted: string[] = [];

    const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const nowLocal = getNowInTimezone(userTimeZone);
    const nowLocalStr = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')} ${String(nowLocal.getHours()).padStart(2, '0')}:${String(nowLocal.getMinutes()).padStart(2, '0')}:${String(nowLocal.getSeconds()).padStart(2, '0')}`;

    const systemPrompt = `You are a scheduling and email assistant. Analyze the user's request and structure it into a series of actions (emails and/or calendar events), or detect if the user is asking a question about their upcoming meetings, calendar, or schedule.

The current local date and time in the user's timezone (${userTimeZone}) is: ${nowLocalStr} (${userTimeZone}).
Use this local current date and time to accurately parse relative times like "tomorrow", "next Monday at 2 PM", etc.
All startDateTime and endDateTime fields in the response should be formatted as timezone-naive ISO strings (e.g. "YYYY-MM-DDTHH:mm:ss") corresponding to the user's local time, without any offset or "Z" suffix.

Determine if the user's intent is to:
1. Perform actions:
   - Send an email
   - Schedule a calendar event
   - Generate a Google Meet meeting link
2. Query/Ask a question about their schedule:
   - e.g. "what meetings do I have", "tell my future meetings", "what task do I have in my calendar", "show my calendar events today"

Guidelines for actions:
- If a calendar event is requested with a meeting link (Google Meet), set "createMeet": true.
- If the user wants the meeting/Meet link to be included inside the email body, use the placeholder string "{{meetLink}}" in the email body. The system will dynamically replace it with the generated Google Meet link.
- If the user only asks to "generate a Google Meet link and send it via email" (without explicitly requesting a calendar invite on their calendar), you should STILL generate a calendar action (with "createMeet": true, "summary": "Meeting Invitation") so we can obtain the Google Meet link, and use the "{{meetLink}}" placeholder in the email body.
- If the user explicitly asks for a calendar invite BUT says "do not send an email" (or does not mention sending an email/message), generate ONLY a calendar action (do not generate an email action).
- If the user explicitly asks to "send an email" but does not mention scheduling a calendar invite or generating a meeting link, generate ONLY an email action.
- Extract any specific text specified for the email body and format it nicely. If not specified, write a polite, concise professional email body.
- Extract the recipient's email address if present in the prompt. If there are multiple recipients, provide them as a comma-separated string (e.g. "email1@gmail.com, email2@gmail.com") in the "recipient" field. If no recipient is present, leave "recipient" field blank or undefined.

You must return a JSON object with this exact structure:
{
  "actions": [
    // Array of actions to perform (emails or calendar events) if any
  ],
  "queryType": "calendar" or "none", // Set "calendar" if the user is asking to view/list/check their calendar events, meetings, schedule, or tasks in their calendar. Otherwise "none".
  "explanation": "Brief explanation of the actions parsed or the query detected"
}

Provide ONLY the raw JSON string in your response. Do not include markdown code block formatting (like \`\`\`json or \`\`\`). Do not include any text before or after the JSON.`;

    const apiKey = process.env.GEMINI_API_KEY || process.env['GEMINI_API-KEY'];
    let executionPlan: LLMResponse = { actions: [], explanation: 'No actions parsed.', queryType: 'none' };

    if (apiKey) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `${systemPrompt}\n\nUser request: "${cleanedPrompt}"`
              }]
            }],
            generationConfig: {
              responseMimeType: "application/json"
            }
          })
        });

        if (res.ok) {
          const json = await res.json();
          const responseText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          executionPlan = JSON.parse(responseText);
          logs.push(`Gemini structured plan: ${executionPlan.explanation}`);
        } else {
          console.error('[Assistant API] Gemini call failed, falling back:', res.statusText);
        }
      } catch (geminiErr) {
        console.error('[Assistant API] Error calling Gemini:', geminiErr);
      }
    }

    // Fallback: Rule-based parsing if Gemini is not configured or failed
    if (!executionPlan.actions || executionPlan.actions.length === 0) {
      logs.push('Falling back to local regex intent parser.');
      const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const emails = cleanedPrompt.match(emailRegex) || [];
      const recipient = emails.join(', ');

      const hasCalendarKeyword = /calendar|invite|schedule/i.test(cleanedPrompt);
      const hasEmailKeyword = /email|mail|message|send/i.test(cleanedPrompt);
      const hasMeetKeyword = /meeting|meet/i.test(cleanedPrompt);
      const isQuery = /what|when|tell|show|list|which|view|check|get|have/i.test(cleanedPrompt);

      let isCalendarInvite = false;
      let isEmail = false;
      let queryType: 'calendar' | 'none' = 'none';

      if (isQuery && (hasCalendarKeyword || hasMeetKeyword)) {
        queryType = 'calendar';
      } else {
        if (hasCalendarKeyword || hasMeetKeyword) {
          isCalendarInvite = true;
        }
        if (hasEmailKeyword) {
          isEmail = true;
        }
        if (!isCalendarInvite && !isEmail) {
          isEmail = true;
        }
      }

      const fallbackActions: Action[] = [];

      if (isCalendarInvite && recipient) {
        const eventTime = parseDateTime(cleanedPrompt, nowLocal);
        const startTime = formatTimezoneNaive(eventTime);
        const endTime = formatTimezoneNaive(new Date(eventTime.getTime() + 60 * 60 * 1000));
        fallbackActions.push({
          type: 'calendar',
          recipient,
          summary: 'Meeting Invitation',
          description: 'Scheduled via AI Assistant',
          startDateTime: startTime,
          endDateTime: endTime,
          createMeet: true
        });
      }

      if (isEmail && recipient) {
        let emailBody = 'I look forward to our meeting.';
        const sayingIndex = cleanedPrompt.toLowerCase().indexOf('saying ');
        if (sayingIndex !== -1) {
          emailBody = cleanedPrompt.substring(sayingIndex + 7).replace(/[".!]$/, '').trim();
        }
        
        if (isCalendarInvite) {
          emailBody += '<br/><br/>Here is the Google Meet link for our meeting: {{meetLink}}';
        }

        fallbackActions.push({
          type: 'email',
          recipient,
          subject: 'Upcoming Meeting',
          body: `<p>${emailBody}</p>`
        });
      }

      executionPlan = {
        actions: fallbackActions,
        queryType,
        explanation: `Rule-based fallback parser (Email detected: ${isEmail}, Calendar detected: ${isCalendarInvite}, Query: ${queryType !== 'none'}).`
      };
    }

    if (executionPlan.actions.length === 0 && executionPlan.queryType !== 'calendar') {
      return NextResponse.json({
        response: "I couldn't identify any email or calendar actions to perform. You can ask me to send emails, schedule meetings, or generate Google Meet links.",
        logs: ["No actions planned."]
      });
    }

    // Sort actions so calendar events (which generate Meet links) run before emails
    const sortedActions = [...executionPlan.actions].sort((a, b) => {
      if (a.type === 'calendar' && b.type === 'email') return -1;
      if (a.type === 'email' && b.type === 'calendar') return 1;
      return 0;
    });

    let generatedMeetLink = '';

    for (const action of sortedActions) {
      const recipient = cleanRecipientList(action.recipient);
      if (!recipient) {
        return NextResponse.json({
          response: `Please specify an email address to ${action.type === 'calendar' ? 'schedule the meeting' : 'send the email'}.`,
          logs: [`Error: Recipient missing for action: ${action.type}`]
        });
      }

      if (action.type === 'calendar') {
        let startStr = action.startDateTime;
        if (!startStr) {
          const fallbackStart = new Date(nowLocal.getTime() + 24 * 60 * 60 * 1000);
          startStr = formatTimezoneNaive(fallbackStart);
        }
        let endStr = action.endDateTime;
        if (!endStr) {
          const fallbackStart = new Date(startStr);
          const fallbackEnd = new Date(fallbackStart.getTime() + 60 * 60 * 1000);
          endStr = formatTimezoneNaive(fallbackEnd);
        }
        const summary = action.summary || 'Meeting Invitation';
        const description = action.description || 'Scheduled via AI Assistant';
        const createMeet = action.createMeet !== false;

        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
        const event: any = {
          summary,
          description,
          start: { dateTime: startStr, timeZone },
          end: { dateTime: endStr, timeZone },
        };

        const emailsArray = recipient.split(/[\s,;]+/).filter(e => e.includes('@'));
        const attendeesList = emailsArray
          .map(email => email.replace(/[.,;]+$/, '').trim())
          .filter(email => email && email.includes('@'))
          .map(email => ({ email }));

        if (attendeesList.length > 0) {
          event.attendees = attendeesList;
        }

        // Debug log payload to file inside workspace
        try {
          const fs = require('fs');
          const path = require('path');
          const debugFilePath = path.join(process.cwd(), 'assistant_debug.log');
          fs.appendFileSync(debugFilePath, JSON.stringify({
            timestamp: new Date().toISOString(),
            recipient,
            emailsArray,
            event
          }, null, 2) + '\n');
        } catch (e) {
          console.error('[Debug Log Error]', e);
        }

        if (createMeet) {
          event.conferenceData = {
            createRequest: {
              requestId: Math.random().toString(36).substring(2),
              conferenceSolutionKey: {
                type: 'hangoutsMeet',
              },
            },
          };
        }

        let token = await getFreshAccessToken(tenant);
        const urlParams = createMeet ? 'conferenceDataVersion=1&sendUpdates=all' : 'sendUpdates=all';
        let res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${urlParams}`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(event),
        });

        if (res.status === 401) {
          console.log('[Calendar API] 401 Unauthorized in direct fetch. Retrying token refresh...');
          token = await getFreshAccessToken(tenant, true);
          res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${urlParams}`, {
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
          throw new Error(`Google Calendar API error: ${errText}`);
        }

        const createdEvent = await res.json();
        if (createdEvent.hangoutLink) {
          generatedMeetLink = createdEvent.hangoutLink;
          logs.push(`Generated Google Meet link: ${generatedMeetLink}`);
        }

        // Cache the event immediately in the database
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
              [accountId, createdEvent.id]
            );

            if (existing.rows.length > 0) {
              await pool.query(
                `UPDATE corsair_entities SET data = $1::jsonb, updated_at = NOW() WHERE id = $2`,
                [JSON.stringify(createdEvent), existing.rows[0].id]
              );
            } else {
              const newId = crypto.randomUUID();
              await pool.query(
                `INSERT INTO corsair_entities (id, account_id, entity_id, entity_type, version, data)
                 VALUES ($1, $2, $3, 'events', '1.0.0', $4::jsonb)`,
                [newId, accountId, createdEvent.id, JSON.stringify(createdEvent)]
              );
            }
            logs.push(`Cached event locally in database.`);
          }
        } catch (dbErr) {
          console.error('[Assistant API] Failed to cache created event in DB:', dbErr);
        }

        logs.push(`Created calendar event for ${recipient}.`);
        actionsExecuted.push(`Calendar invite scheduled for ${new Date(startStr).toLocaleString()}`);
      }

      if (action.type === 'email') {
        const subject = action.subject || 'Meeting Update';
        let body = action.body || 'I look forward to our meeting.';

        // Replace the meeting link placeholder
        if (body.includes('{{meetLink}}')) {
          if (generatedMeetLink) {
            body = body.replace(/\{\{meetLink\}\}/g, `<a href="${generatedMeetLink}">${generatedMeetLink}</a>`);
          } else {
            body = body.replace(/\{\{meetLink\}\}/g, '(No meeting link generated)');
          }
        }

        const emailsToSend = recipient.split(/[\s,;]+/).map(e => e.trim()).filter(Boolean);
        for (const emailAddr of emailsToSend) {
          const emailParts = [
            `To: ${emailAddr}`,
            `Subject: ${subject}`,
            'Content-Type: text/html; charset=utf-8',
            'MIME-Version: 1.0',
            '',
            body.startsWith('<p>') || body.startsWith('<div>') ? body : `<p>${body}</p>`,
          ];
          const email = emailParts.join('\r\n');
          const raw = Buffer.from(email).toString('base64url');

          await tenant.gmail.api.messages.send({ raw });
        }
        logs.push(`Sent email to ${recipient}.`);
        actionsExecuted.push(`Email sent with subject "${subject}"`);
      }
    }

    if (executionPlan.queryType === 'calendar') {
      let calendarEventsList: any[] = [];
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
          const dbRes = await pool.query(
            `SELECT data FROM corsair_entities 
             WHERE account_id = $1 
               AND entity_type = 'events'
             ORDER BY COALESCE(data->'start'->>'dateTime', data->'start'->>'date') ASC`,
            [accountId]
          );
          
          const startOfToday = new Date(nowLocal);
          startOfToday.setHours(0, 0, 0, 0);
          const minStr = startOfToday.toISOString();

          calendarEventsList = dbRes.rows.map(row => row.data).filter((event: any) => {
            const start = event.start?.dateTime || event.start?.date || '';
            return start >= minStr;
          });
        }
      } catch (err) {
        console.error('[Assistant API] Failed to fetch events for query:', err);
      }

      if (apiKey) {
        const eventsDescription = calendarEventsList.map((e, idx) => {
          const start = e.start?.dateTime || e.start?.date || '';
          const dateStr = new Date(start).toLocaleString();
          return `${idx + 1}. Event: "${e.summary}"\n   Time: ${dateStr}\n   Description: ${e.description || 'No description'}\n   Location: ${e.location || 'No location'}`;
        }).join('\n\n');

        const queryPrompt = `The user is asking: "${prompt}"
Here is the list of upcoming events in their calendar (timezone: ${userTimeZone}, local time is ${nowLocalStr}):
${eventsDescription || '(No upcoming events scheduled)'}

Provide a friendly, helpful, and concise response directly answering the user's question. List the events clearly with dates and times.`;

        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [{
                  text: queryPrompt
                }]
              }]
            })
          });

          if (res.ok) {
            const json = await res.json();
            const responseText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
            return NextResponse.json({
              response: responseText,
              logs: [...logs, `Answered user's calendar query with ${calendarEventsList.length} events.`]
            });
          }
        } catch (geminiQueryErr) {
          console.error('[Assistant API] Error calling Gemini for calendar query:', geminiQueryErr);
        }
      }

      // Fallback response for calendar query
      if (calendarEventsList.length === 0) {
        return NextResponse.json({
          response: "You have no upcoming events or tasks scheduled in your calendar.",
          logs: [...logs, "Local query fallback - empty calendar."]
        });
      }

      const listStr = calendarEventsList.map(e => {
        const start = e.start?.dateTime || e.start?.date || '';
        const dateStr = new Date(start).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
        return `• **${e.summary}**: ${dateStr}`;
      }).join('\n');

      return NextResponse.json({
        response: `Here are your upcoming calendar events:\n\n${listStr}`,
        logs: [...logs, "Local query fallback - calendar listing."]
      });
    }

    const actionsStr = actionsExecuted.join(' and ');
    const aiResponse = `I've processed your request successfully: ${actionsStr}.`;

    return NextResponse.json({
      response: aiResponse,
      logs
    });
  } catch (err: any) {
    console.error('Assistant API error:', err);
    try {
      const fs = require('fs');
      const path = require('path');
      const debugFilePath = path.join(process.cwd(), 'assistant_debug.log');
      fs.appendFileSync(debugFilePath, JSON.stringify({
        timestamp: new Date().toISOString(),
        error: err.message,
        stack: err.stack
      }, null, 2) + '\n');
    } catch (e) {}
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
