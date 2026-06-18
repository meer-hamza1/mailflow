export function classifyEmailPriorityLocal(subject: string, body: string): 'High' | 'Medium' | 'Low' {
  const text = `${subject} ${body}`.toLowerCase();
  
  if (
    text.includes('urgent') || 
    text.includes('asap') || 
    text.includes('critical') || 
    text.includes('security alert') || 
    text.includes('action required') || 
    text.includes('important: action') ||
    text.includes('failure')
  ) {
    return 'High';
  }
  
  if (
    text.includes('meeting') || 
    text.includes('schedule') || 
    text.includes('invite') || 
    text.includes('question') || 
    text.includes('feedback') || 
    text.includes('update') ||
    text.includes('discussion')
  ) {
    return 'Medium';
  }
  
  return 'Low';
}

export async function classifyEmailPriority(subject: string, body: string): Promise<'High' | 'Medium' | 'Low'> {
  const apiKey = process.env.GEMINI_API_KEY || process.env['GEMINI_API-KEY'];
  
  if (!apiKey) {
    return classifyEmailPriorityLocal(subject, body);
  }

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `You are an email triaging assistant. Classify the following email into one of three priority levels: High, Medium, or Low.
Respond with exactly one word: "High", "Medium", or "Low". Do not output anything else.

Subject: ${subject}
Body: ${body}`
          }]
        }]
      })
    });

    if (!res.ok) {
      throw new Error(`Gemini API error: ${res.statusText}`);
    }

    const json = await res.json();
    const resultText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Low';
    
    if (resultText.includes('High')) return 'High';
    if (resultText.includes('Medium')) return 'Medium';
    return 'Low';
  } catch (err) {
    console.error('Error classifying email priority via Gemini, falling back:', err);
    return classifyEmailPriorityLocal(subject, body);
  }
}

