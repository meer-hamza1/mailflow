const cleanRecipientList = (rec) => {
  if (!rec) return '';
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = rec.match(emailRegex) || [];
  return emails.map(e => e.trim()).join(', ');
};

function getNowInTimezone(timeZone) {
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
  
  const getPart = (type) => {
    const part = parts.find(p => p.type === type);
    return part ? parseInt(part.value, 10) : 0;
  };
  
  return new Date(getPart('year'), getPart('month') - 1, getPart('day'), getPart('hour'), getPart('minute'), getPart('second'));
}

function formatTimezoneNaive(d) {
  const pad = (n) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function parseDateTime(text, now) {
  let targetDate = new Date(now);
  const cleanText = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '');
  const lowerText = cleanText.toLowerCase();

  let daysToAdd = 0;
  let isWeekdaySpecified = false;

  if (lowerText.includes('tomorrow')) {
    daysToAdd = 1;
  } else if (lowerText.includes('today')) {
    daysToAdd = 0;
  } else {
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
        daysToAdd += 7;
      }
    }
  }

  targetDate.setDate(now.getDate() + daysToAdd);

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

  return targetDate;
}

const prompt = "Send a calendar invite to meerhamza11449@gmail.com today at 12:35PM . Send him an email too saying I look forward to our meeting";
const tz = "Asia/Kolkata";
const nowLocal = getNowInTimezone(tz);

console.log("nowLocal:", nowLocal.toLocaleString());
console.log("Cleaned Recipient:", cleanRecipientList(prompt));
const parsed = parseDateTime(prompt, nowLocal);
console.log("Parsed Date-Time:", parsed.toLocaleString());
console.log("Formatted Naive:", formatTimezoneNaive(parsed));
