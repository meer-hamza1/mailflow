'use client';

import { useEffect, useState, useMemo, FormEvent } from 'react';
import {
  CalendarClock, CalendarDays, CalendarRange, ChevronLeft, ChevronRight,
  Clock, Filter, Flag, Loader2, LogIn, Mail, MapPin, Plus, Search, Users, Video, X, Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';

/* ─── types ─── */
interface EventDateTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}
interface Attendee {
  email?: string;
  displayName?: string;
  responseStatus?: string;
  self?: boolean;
  organizer?: boolean;
}
interface CalendarEvent {
  id: string;
  summary: string;
  description: string;
  location: string;
  start: EventDateTime;
  end: EventDateTime;
  status: string;
  htmlLink: string;
  hangoutLink: string;
  attendees: Attendee[];
  organizer?: { email?: string; displayName?: string; self?: boolean };
  colorId?: string;
  eventType: string;
}

/* ─── helpers ─── */
const EVENT_COLORS = [
  { bg: 'bg-neutral-900/10 dark:bg-neutral-800', border: 'border-neutral-900/20 dark:border-white/10', text: 'text-neutral-900 dark:text-neutral-50' },
  { bg: 'bg-[#009689]/10 dark:bg-[#009689]/20', border: 'border-[#009689]/20 dark:border-[#009689]/30', text: 'text-[#009689] dark:text-teal-400' },
  { bg: 'bg-[#ffb900]/10 dark:bg-[#ffb900]/20', border: 'border-[#ffb900]/20 dark:border-[#ffb900]/30', text: 'text-[#ffb900] dark:text-amber-400' },
  { bg: 'bg-[#4285f4]/10 dark:bg-[#4285f4]/20', border: 'border-[#4285f4]/20 dark:border-[#4285f4]/30', text: 'text-[#4285f4] dark:text-blue-400' },
  { bg: 'bg-[#e11d48]/10 dark:bg-[#e11d48]/20', border: 'border-[#e11d48]/20 dark:border-[#e11d48]/30', text: 'text-[#e11d48] dark:text-rose-400' },
  { bg: 'bg-[#8e24aa]/10 dark:bg-[#8e24aa]/20', border: 'border-[#8e24aa]/20 dark:border-[#8e24aa]/30', text: 'text-[#8e24aa] dark:text-purple-400' },
  { bg: 'bg-[#e67c73]/10 dark:bg-[#e67c73]/20', border: 'border-[#e67c73]/20 dark:border-[#e67c73]/30', text: 'text-[#e67c73] dark:text-[#fca5a5]' },
  { bg: 'bg-[#0ea5e9]/10 dark:bg-[#0ea5e9]/20', border: 'border-[#0ea5e9]/20 dark:border-[#0ea5e9]/30', text: 'text-[#0ea5e9] dark:text-sky-400' },
];

const BADGE_VARIANTS: ('default' | 'secondary' | 'outline')[] = ['default', 'secondary', 'outline'];

function getEventColorIdx(event: CalendarEvent): number {
  if (event.colorId) {
    const idx = parseInt(event.colorId, 10);
    if (idx >= 1 && idx <= EVENT_COLORS.length) return idx - 1;
  }
  let hash = 0;
  for (let i = 0; i < event.summary.length; i++) hash = event.summary.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash) % EVENT_COLORS.length;
}

function getEventDateTime(dt: EventDateTime): Date {
  if (dt.dateTime) return new Date(dt.dateTime);
  if (dt.date) return new Date(dt.date + 'T00:00:00');
  return new Date();
}

function isAllDay(event: CalendarEvent): boolean {
  return !!(event.start?.date && !event.start?.dateTime);
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatEventTime(event: CalendarEvent): string {
  if (isAllDay(event)) return 'All day';
  const s = getEventDateTime(event.start);
  const e = getEventDateTime(event.end);
  return `${formatTime(s)} - ${formatTime(e)}`;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function getEventLabel(event: CalendarEvent): string {
  if (event.hangoutLink) return 'Meeting';
  if (event.attendees.length > 0) return 'Call';
  if (event.eventType === 'focusTime') return 'Focus';
  if (event.eventType === 'outOfOffice') return 'OOO';
  return 'Event';
}

function getRelativeDay(date: Date, today: Date): string {
  const diff = Math.floor((date.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return date.toLocaleDateString([], { weekday: 'short' });
}

const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TIME_LABELS = ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM'];
const TIME_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]; // 8 AM to 5 PM

/* ─── event detail popup ─── */
function EventPopup({ 
  event, 
  onClose, 
  onDelete, 
  onEdit 
}: { 
  event: CalendarEvent; 
  onClose: () => void;
  onDelete: (id: string) => void;
  onEdit: (event: CalendarEvent) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10 rounded-3xl shadow-2xl w-[420px] max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="p-6">
          <div className="flex items-start justify-between gap-3 mb-4">
            <h3 className="font-semibold text-lg leading-tight text-neutral-950 dark:text-neutral-50">{event.summary}</h3>
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer text-neutral-500 dark:text-[#a1a1a1]">
              <X className="size-4" />
            </button>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-sm text-neutral-600 dark:text-[#a1a1a1]">
              <Clock className="size-4 shrink-0 text-neutral-400 dark:text-[#a1a1a1]" />
              <span>{formatEventTime(event)}</span>
            </div>
            {event.location && (
              <div className="flex items-center gap-3 text-sm text-neutral-600 dark:text-[#a1a1a1]">
                <MapPin className="size-4 shrink-0 text-neutral-400 dark:text-[#a1a1a1]" />
                <span>{event.location}</span>
              </div>
            )}
            {event.hangoutLink && (
              <div className="flex items-center gap-3 text-sm">
                <Video className="size-4 shrink-0 text-neutral-400 dark:text-[#a1a1a1]" />
                <a href={event.hangoutLink} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline">
                  Join Google Meet
                </a>
              </div>
            )}
            {event.description && (
              <div className="pt-3 border-t border-neutral-100 dark:border-white/10">
                <p className="text-sm text-neutral-600 dark:text-[#a1a1a1] whitespace-pre-wrap">{event.description}</p>
              </div>
            )}
            {event.attendees.length > 0 && (
              <div className="pt-3 border-t border-neutral-100 dark:border-white/10">
                <div className="flex items-center gap-2 mb-2">
                  <Users className="size-4 text-neutral-400 dark:text-[#a1a1a1]" />
                  <span className="text-sm font-medium text-neutral-900 dark:text-neutral-50">{event.attendees.length} guest{event.attendees.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="space-y-1.5 ml-6">
                  {event.attendees.slice(0, 10).map((a, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      <div className={`size-2 rounded-full shrink-0 ${
                        a.responseStatus === 'accepted' ? 'bg-green-500' :
                        a.responseStatus === 'declined' ? 'bg-red-500' :
                        a.responseStatus === 'tentative' ? 'bg-yellow-500' : 'bg-neutral-300 dark:bg-neutral-600'
                      }`} />
                      <span className="text-neutral-600 dark:text-[#a1a1a1] truncate">
                        {a.displayName || a.email}
                        {a.organizer && <span className="text-neutral-400 dark:text-neutral-500 ml-1">(organizer)</span>}
                        {a.self && <span className="text-neutral-400 dark:text-neutral-500 ml-1">(you)</span>}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {event.htmlLink && (
              <div className="pt-3 border-t border-neutral-100 dark:border-white/10">
                <a href={event.htmlLink} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
                  Open in Google Calendar →
                </a>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-white/10 mt-4">
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl px-4 flex items-center gap-1.5 cursor-pointer dark:border-white/10 dark:text-neutral-50 dark:hover:bg-neutral-800"
                onClick={() => onEdit(event)}
              >
                Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl px-4 text-red-600 dark:text-red-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 border-red-100 dark:border-red-950/50 flex items-center gap-1.5 cursor-pointer"
                onClick={() => onDelete(event.id)}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── main page ─── */
export default function CalendarPage() {
  const [session, setSession] = useState<{ email: string | null } | null>(null);
  const [isGoogleConnected, setIsGoogleConnected] = useState(true);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [calMonth, setCalMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'month' | 'week' | 'agenda'>('month');
  const [showNewEvent, setShowNewEvent] = useState(false);
  const [eventToEdit, setEventToEdit] = useState<CalendarEvent | null>(null);

  const today = new Date();

  const handleDeleteEvent = async (id: string) => {
    if (!confirm('Are you sure you want to delete this event?')) return;
    try {
      const res = await fetch(`/api/calendar/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete event');
      setSelectedEvent(null);
      fetchEvents();
    } catch (err: any) {
      alert(err.message || 'Failed to delete event');
    }
  };

  const handleEditEvent = (event: CalendarEvent) => {
    setSelectedEvent(null);
    setEventToEdit(event);
    setShowNewEvent(true);
  };

  // Fetch events for the current month range
  const fetchEvents = () => {
    setLoading(true);
    const timeMin = addDays(currentDate, -7).toISOString();
    const timeMax = addDays(currentDate, 30).toISOString();
    fetch(`/api/calendar?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`)
      .then(r => {
        if (!r.ok) {
          return r.json().then(data => {
            if (data.error && (
              data.error.includes('Account not found') || 
              data.error.includes('credentials') || 
              data.error.includes('Credentials not found') ||
              data.error.includes('access token not found')
            )) {
              setIsGoogleConnected(false);
            }
            throw new Error(data.error || 'Failed to fetch calendar');
          });
        }
        return r.json();
      })
      .then(data => {
        setEvents(data.events || []);
        setIsGoogleConnected(true);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  const fetchSession = () => {
    fetch('/api/auth/session')
      .then(r => {
        if (!r.ok) throw new Error('Not logged in');
        return r.json();
      })
      .then(data => setSession(data))
      .catch(() => setSession({ email: null }));
  };

  useEffect(() => {
    fetchSession();
  }, []);

  useEffect(() => { fetchEvents(); }, [currentDate]);

  // Today's events
  const todayEvents = useMemo(() =>
    events.filter(ev => isSameDay(getEventDateTime(ev.start), currentDate))
      .sort((a, b) => {
        if (isAllDay(a) && !isAllDay(b)) return -1;
        if (!isAllDay(a) && isAllDay(b)) return 1;
        return getEventDateTime(a.start).getTime() - getEventDateTime(b.start).getTime();
      }),
    [events, currentDate]
  );

  const timedTodayEvents = todayEvents.filter(e => !isAllDay(e));

  // Upcoming events (next 7 days, excluding today)
  const upcomingEvents = useMemo(() => {
    const tomorrow = addDays(currentDate, 1);
    const weekLater = addDays(currentDate, 8);
    return events
      .filter(ev => {
        const d = getEventDateTime(ev.start);
        return d >= tomorrow && d < weekLater;
      })
      .sort((a, b) => getEventDateTime(a.start).getTime() - getEventDateTime(b.start).getTime())
      .slice(0, 5);
  }, [events, currentDate]);

  // Filtered events
  const filteredEvents = search
    ? events.filter(e => e.summary.toLowerCase().includes(search.toLowerCase()))
    : events;

  // Mini calendar weeks
  const calWeeks = useMemo(() => {
    const first = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
    const start = addDays(first, -first.getDay());
    const result: Date[][] = [];
    let cur = start;
    for (let w = 0; w < 5; w++) {
      const week: Date[] = [];
      for (let d = 0; d < 7; d++) {
        week.push(new Date(cur));
        cur = addDays(cur, 1);
      }
      result.push(week);
    }
    return result;
  }, [calMonth]);

  // Navigate
  const goPrev = () => setCurrentDate(addDays(currentDate, -1));
  const goNext = () => setCurrentDate(addDays(currentDate, 1));

  // Compute event position in the day timeline (8 AM - 5 PM = 10 hours)
  function getEventPosition(event: CalendarEvent) {
    const start = getEventDateTime(event.start);
    const end = getEventDateTime(event.end);
    const startMinutes = start.getHours() * 60 + start.getMinutes();
    const endMinutes = end.getHours() * 60 + end.getMinutes();
    const dayStartMinutes = 8 * 60; // 8 AM
    const totalMinutes = 10 * 60; // 10 hours span
    const topPercent = Math.max(0, ((startMinutes - dayStartMinutes) / totalMinutes) * 100);
    const heightPercent = Math.max(5, ((endMinutes - startMinutes) / totalMinutes) * 100);
    return { top: `${topPercent}%`, height: `${heightPercent}%` };
  }

  const dayStr = currentDate.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });

  // Get upcoming event icon
  function getUpcomingIcon(event: CalendarEvent) {
    if (event.hangoutLink) return <Video className="size-4 text-neutral-500 dark:text-[#a1a1a1]" />;
    if (event.attendees.length > 0) return <Users className="size-4 text-neutral-500 dark:text-[#a1a1a1]" />;
    return <Flag className="size-4 text-neutral-500 dark:text-[#a1a1a1]" />;
  }

  return (
    <div>
      <div className="bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 w-full min-h-screen transition-colors overflow-visible">
        <div className="min-h-[956px] flex flex-col">

          {/* Header */}
          <header className="bg-white dark:bg-neutral-950 border-neutral-200 dark:border-white/10 border-b border-solid flex px-8 py-4 justify-between items-center">
            <Link href="/">
              <div className="flex items-center gap-3 cursor-pointer">
                <div className="size-10 shadow-sm dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] rounded-xl bg-neutral-900 dark:bg-neutral-200 text-neutral-50 dark:text-neutral-900 flex justify-center items-center">
                  <Mail className="size-5" />
                </div>
                <div className="font-semibold text-xl leading-7 tracking-tight">mailflow</div>
              </div>
            </Link>
            <div className="flex items-center gap-3">
              <ThemeToggle />
              {session?.email ? (
                <div className="flex items-center gap-4">
                  <span className="text-sm text-neutral-600 dark:text-[#a1a1a1] font-medium">{session.email}</span>
                  <a href="/api/auth/logout">
                    <Button variant="outline" className="gap-2 border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-50 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-full cursor-pointer">
                      Sign Out
                    </Button>
                  </a>
                </div>
              ) : (
                <a href="/api/auth/google/connect">
                  <Button className="font-medium rounded-full text-neutral-950 dark:text-neutral-50 text-sm leading-5 px-4 py-2 gap-2 cursor-pointer" variant="ghost">
                    <LogIn className="size-4" />
                    Connect Gmail
                  </Button>
                </a>
              )}
            </div>
          </header>

          <div className="flex flex-1">

            {/* Sidebar */}
            <aside className="bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 border-r border-solid p-6 w-60">
              <Button
                className="shadow-sm dark:shadow-[0_10px_30px_rgba(0,0,0,0.35)] font-medium rounded-xl bg-neutral-900 dark:bg-neutral-200 text-neutral-50 dark:text-neutral-900 text-sm leading-5 mb-6 px-4 py-3 justify-start gap-2 w-full cursor-pointer"
                onClick={() => setShowNewEvent(true)}
              >
                <Plus className="size-4" />
                New Event
              </Button>

              <nav className="flex flex-col gap-1">
                <Link href="/inbox">
                  <Button className="font-medium rounded-xl text-neutral-500 dark:text-[#a1a1a1] text-sm leading-5 px-4 py-3 justify-start gap-3 w-full cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-50" variant="ghost">
                    <Mail className="size-4" />
                    Inbox
                  </Button>
                </Link>
                <Button
                  className={`font-medium rounded-xl text-sm leading-5 px-4 py-3 justify-start gap-3 w-full cursor-pointer ${view === 'month' ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-50' : 'text-neutral-500 dark:text-[#a1a1a1]'}`}
                  variant="ghost"
                  onClick={() => setView('month')}
                >
                  <CalendarDays className="size-4" />
                  Month
                </Button>
                <Button
                  className={`font-medium rounded-xl text-sm leading-5 px-4 py-3 justify-start gap-3 w-full cursor-pointer ${view === 'week' ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-50' : 'text-neutral-500 dark:text-[#a1a1a1]'}`}
                  variant="ghost"
                  onClick={() => setView('week')}
                >
                  <CalendarRange className="size-4" />
                  Week
                </Button>
                <Button
                  className={`font-medium rounded-xl text-sm leading-5 px-4 py-3 justify-start gap-3 w-full cursor-pointer ${view === 'agenda' ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-50' : 'text-neutral-500 dark:text-[#a1a1a1]'}`}
                  variant="ghost"
                  onClick={() => setView('agenda')}
                >
                  <CalendarClock className="size-4" />
                  Agenda
                </Button>
                <Link href="/assistant">
                  <Button className="font-medium rounded-xl text-neutral-500 dark:text-[#a1a1a1] text-sm leading-5 px-4 py-3 justify-start gap-3 w-full cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-50 mt-1" variant="ghost">
                    <Sparkles className="size-4 text-purple-600 dark:text-purple-400" />
                    AI Assistant
                  </Button>
                </Link>
              </nav>

              {/* Mini Calendar */}
              <div className="shadow-sm dark:shadow-[0_10px_30px_rgba(0,0,0,0.28)] rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10 border-solid mt-8 p-4">
                <div className="flex justify-between items-center">
                  <div className="font-semibold text-sm leading-5 text-neutral-950 dark:text-neutral-50">
                    {MONTH_NAMES[calMonth.getMonth()]} {calMonth.getFullYear()}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      className="size-8 rounded-full dark:text-neutral-50 dark:hover:bg-neutral-800" size="icon" variant="ghost"
                      onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button
                      className="size-8 rounded-full dark:text-neutral-50 dark:hover:bg-neutral-800" size="icon" variant="ghost"
                      onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-7 font-medium text-center text-neutral-500 dark:text-[#a1a1a1] text-[11px] mt-4 gap-1">
                  {DAY_LABELS.map(d => <div key={d}>{d}</div>)}
                </div>
                <div className="grid grid-cols-7 text-center text-sm leading-5 mt-2 gap-1">
                  {calWeeks.flat().map((day, i) => {
                    const isCurrentMonth = day.getMonth() === calMonth.getMonth();
                    const isToday = isSameDay(day, today);
                    const isSelected = isSameDay(day, currentDate);
                    return (
                      <button
                        key={i}
                        onClick={() => setCurrentDate(day)}
                        className={`rounded-lg p-2 transition-colors cursor-pointer ${
                          !isCurrentMonth ? 'text-neutral-400 dark:text-[#a1a1a1]' :
                          isSelected ? 'bg-neutral-900 dark:bg-neutral-200 text-white dark:text-neutral-900 font-semibold' :
                          isToday ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-semibold' :
                          'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-50'
                        }`}
                      >
                        {day.getDate()}
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Main content */}
            <main className="bg-neutral-100/20 dark:bg-neutral-950 px-8 py-6 flex-1 overflow-y-auto">
              {/* Header */}
              <div className="flex justify-between items-center">
                <div>
                  <h1 className="font-semibold text-3xl leading-9 tracking-tight text-neutral-950 dark:text-neutral-50">Calendar</h1>
                  <p className="text-neutral-500 dark:text-[#a1a1a1] text-sm leading-5 mt-1">
                    {loading ? 'Loading events...' : `${events.length} event${events.length !== 1 ? 's' : ''} this month`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Search className="pointer-events-none top-1/2 size-4 -translate-y-1/2 text-neutral-500 dark:text-[#a1a1a1] absolute left-3" />
                    <Input
                      className="rounded-xl pl-9 w-70 h-11 bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-neutral-50"
                      placeholder="Search events"
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Grid layout */}
              {!isGoogleConnected ? (
                <div className="p-12 text-center max-w-md mx-auto my-12 flex flex-col items-center gap-6 shadow-[0_20px_60px_rgba(0,0,0,0.05)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.35)] rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10">
                  <div className="size-16 rounded-full bg-red-50 dark:bg-red-950/30 text-red-500 dark:text-red-400 flex justify-center items-center">
                    <CalendarClock className="size-8 animate-pulse" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-semibold text-xl text-neutral-900 dark:text-neutral-50">Connect Google Calendar</h3>
                    <p className="text-sm text-neutral-500 dark:text-[#a1a1a1] leading-normal">
                      This account is not yet connected to Google. Link your Google Calendar to view your schedule and organize events.
                    </p>
                  </div>
                  <a href="/api/auth/google/connect">
                    <Button className="bg-neutral-900 dark:bg-neutral-200 text-neutral-50 dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-300 rounded-full px-6 h-11 cursor-pointer">
                      Connect Google Calendar
                    </Button>
                  </a>
                </div>
              ) : (
                <div className="grid grid-cols-[1.6fr_0.9fr] mt-6 gap-6">

                {/* Today Card */}
                <Card className="shadow-sm dark:shadow-[0_12px_40px_rgba(0,0,0,0.28)] rounded-3xl bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 border-0 border-solid p-6 gap-4">
                  <CardHeader className="p-0 gap-2">
                    <div className="flex justify-between items-center">
                      <div>
                        <CardTitle className="text-xl leading-7 text-neutral-950 dark:text-neutral-50">
                          {isSameDay(currentDate, today) ? 'Today' : currentDate.toLocaleDateString([], { weekday: 'long' })}
                        </CardTitle>
                        <CardDescription className="text-neutral-500 dark:text-[#a1a1a1]">{dayStr}</CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button className="rounded-full px-3 dark:border-white/10 dark:text-neutral-50 dark:hover:bg-neutral-800" size="sm" variant="outline" onClick={goPrev}>
                          <ChevronLeft className="size-4" />
                        </Button>
                        <Button className="rounded-full px-3 dark:border-white/10 dark:text-neutral-50 dark:hover:bg-neutral-800" size="sm" variant="outline" onClick={goNext}>
                          <ChevronRight className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0 gap-4">
                    <div className="grid grid-cols-[72px_1fr] gap-4">
                      {/* Time labels */}
                      <div className="space-y-8 text-right text-neutral-500 dark:text-[#a1a1a1] text-xs leading-4 pt-2">
                        {TIME_LABELS.map(t => <div key={t}>{t}</div>)}
                      </div>

                      {/* Timeline */}
                      <div className="relative rounded-2xl bg-white dark:bg-neutral-950 border-neutral-200 dark:border-white/10 border border-solid p-4" style={{ minHeight: '420px' }}>
                        {/* Dashed grid lines */}
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => (
                          <div
                            key={i}
                            className="border-neutral-200 dark:border-white/10 border-t border-dashed absolute inset-x-4"
                            style={{ top: `${(i / 10) * 100}%` }}
                          />
                        ))}

                        {/* Events */}
                        {timedTodayEvents.length === 0 && !loading && (
                          <div className="absolute inset-0 flex items-center justify-center text-neutral-400 dark:text-[#a1a1a1] text-sm">
                            No events scheduled
                          </div>
                        )}
                        {timedTodayEvents.map((ev, idx) => {
                          const pos = getEventPosition(ev);
                          const colorSet = EVENT_COLORS[getEventColorIdx(ev)];
                          const badgeVariant = BADGE_VARIANTS[idx % BADGE_VARIANTS.length];
                          return (
                            <button
                              key={ev.id}
                              onClick={() => setSelectedEvent(ev)}
                              className={`w-[calc(100%-2rem)] shadow-sm dark:shadow-[0_10px_24px_rgba(0,0,0,0.28)] rounded-2xl ${colorSet.bg} ${colorSet.border} border border-solid absolute left-4 p-4 cursor-pointer hover:opacity-80 transition-opacity text-left`}
                              style={{ top: pos.top, height: pos.height, minHeight: '60px' }}
                            >
                              <div className="flex justify-between items-start">
                                <div>
                                  <div className={`font-semibold text-sm leading-5 ${colorSet.text}`}>{ev.summary}</div>
                                  <div className="text-neutral-500 dark:text-[#a1a1a1] text-xs leading-4 mt-1">{formatEventTime(ev)}</div>
                                </div>
                                <Badge className="rounded-full" variant={badgeVariant}>{getEventLabel(ev)}</Badge>
                              </div>
                            </button>
                          );
                        })}

                        {/* All-day events at top */}
                        {todayEvents.filter(isAllDay).map((ev) => {
                          const colorSet = EVENT_COLORS[getEventColorIdx(ev)];
                          return (
                            <button
                              key={ev.id}
                              onClick={() => setSelectedEvent(ev)}
                              className={`w-[calc(100%-2rem)] shadow-sm dark:shadow-[0_10px_24px_rgba(0,0,0,0.28)] rounded-2xl ${colorSet.bg} ${colorSet.border} border border-solid absolute left-4 top-0 p-3 cursor-pointer hover:opacity-80 transition-opacity text-left`}
                            >
                              <div className="flex justify-between items-center">
                                <div className={`font-semibold text-sm leading-5 ${colorSet.text}`}>{ev.summary}</div>
                                <Badge className="rounded-full" variant="outline">All Day</Badge>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Right column */}
                <div className="flex flex-col gap-6">

                  {/* Upcoming Card */}
                  <Card className="shadow-sm dark:shadow-[0_12px_40px_rgba(0,0,0,0.28)] rounded-3xl bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 border-0 border-solid p-6 gap-4">
                    <CardHeader className="p-0 gap-2">
                      <CardTitle className="text-lg leading-7 text-neutral-950 dark:text-neutral-50">Upcoming</CardTitle>
                      <CardDescription className="text-neutral-500 dark:text-[#a1a1a1]">Next 7 days</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 gap-3">
                      {upcomingEvents.length === 0 && !loading && (
                        <div className="rounded-2xl bg-neutral-100 dark:bg-neutral-800 p-4 text-center text-neutral-400 dark:text-[#a1a1a1] text-sm">
                          No upcoming events
                        </div>
                      )}
                      {upcomingEvents.map(ev => (
                        <button
                          key={ev.id}
                          onClick={() => setSelectedEvent(ev)}
                          className="rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex p-4 justify-between items-center w-full text-left hover:bg-neutral-200/60 dark:hover:bg-neutral-700/65 transition-colors cursor-pointer border border-transparent dark:border-white/10"
                        >
                          <div>
                            <div className="font-medium text-sm leading-5 text-neutral-950 dark:text-neutral-50">{ev.summary}</div>
                            <div className="text-neutral-500 dark:text-[#a1a1a1] text-xs leading-4">
                              {getRelativeDay(getEventDateTime(ev.start), today)} · {isAllDay(ev) ? 'All day' : formatTime(getEventDateTime(ev.start))}
                            </div>
                          </div>
                          {getUpcomingIcon(ev)}
                        </button>
                      ))}
                    </CardContent>
                  </Card>

                  {/* Availability Card */}
                  <Card className="shadow-sm dark:shadow-[0_12px_40px_rgba(0,0,0,0.28)] rounded-3xl bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 border-0 border-solid p-6 gap-4">
                    <CardHeader className="p-0 gap-2">
                      <CardTitle className="text-lg leading-7 text-neutral-950 dark:text-neutral-50">Today&apos;s Summary</CardTitle>
                      <CardDescription className="text-neutral-500 dark:text-[#a1a1a1]">{dayStr}</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 gap-3">
                      <div className="text-sm leading-5 flex justify-between items-center">
                        <span className="text-neutral-500 dark:text-[#a1a1a1]">Total events</span>
                        <span className="font-medium text-neutral-950 dark:text-neutral-50">{todayEvents.length}</span>
                      </div>
                      <div className="text-sm leading-5 flex justify-between items-center">
                        <span className="text-neutral-500 dark:text-[#a1a1a1]">Meetings</span>
                        <span className="font-medium text-neutral-950 dark:text-neutral-50">{todayEvents.filter(e => e.attendees.length > 0).length}</span>
                      </div>
                      <div className="text-sm leading-5 flex justify-between items-center">
                        <span className="text-neutral-500 dark:text-[#a1a1a1]">All day</span>
                        <span className="font-medium text-neutral-950 dark:text-neutral-50">{todayEvents.filter(isAllDay).length}</span>
                      </div>
                      {todayEvents.length > 0 && (
                        <>
                          <div className="rounded-full bg-neutral-100 dark:bg-neutral-800 mt-2 h-3 overflow-hidden">
                            <div
                              className="rounded-full bg-neutral-900 dark:bg-neutral-200 h-full transition-all duration-500"
                              style={{ width: `${Math.min(100, (todayEvents.filter(e => !isAllDay(e)).length / 8) * 100)}%` }}
                            />
                          </div>
                          <p className="text-xs text-neutral-400 dark:text-[#a1a1a1] mt-1">
                            {todayEvents.filter(e => !isAllDay(e)).length} of ~8 working hours scheduled
                          </p>
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </main>
          </div>
        </div>
      </div>

      {/* Event popup */}
      {selectedEvent && (
        <EventPopup 
          event={selectedEvent} 
          onClose={() => setSelectedEvent(null)} 
          onDelete={handleDeleteEvent}
          onEdit={handleEditEvent}
        />
      )}

      {/* New event modal */}
      {showNewEvent && (
        <NewEventModal
          defaultDate={currentDate}
          eventToEdit={eventToEdit}
          onClose={() => {
            setShowNewEvent(false);
            setEventToEdit(null);
          }}
          onSave={() => {
            setShowNewEvent(false);
            setEventToEdit(null);
            fetchEvents();
          }}
        />
      )}
    </div>
  );
}

/* ─── new event modal ─── */
function NewEventModal({ defaultDate, eventToEdit, onClose, onSave }: {
  defaultDate: Date;
  eventToEdit?: CalendarEvent | null;
  onClose: () => void;
  onSave: () => void;
}) {
  const toLocalISOString = (d: Date) => {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const formatInputDateTime = (dtStr?: string, dStr?: string) => {
    if (dtStr) {
      const d = new Date(dtStr);
      if (isNaN(d.getTime())) return '';
      const pad = (n: number) => n.toString().padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    if (dStr) {
      return dStr;
    }
    return '';
  };

  const isEditing = !!eventToEdit;

  const defaultStart = new Date(defaultDate);
  defaultStart.setHours(new Date().getHours() + 1, 0, 0, 0);
  const defaultEnd = new Date(defaultStart);
  defaultEnd.setHours(defaultEnd.getHours() + 1);

  const [title, setTitle] = useState(eventToEdit?.summary || '');
  const [allDay, setAllDay] = useState(eventToEdit ? (!!eventToEdit.start?.date && !eventToEdit.start?.dateTime) : false);
  const [startDT, setStartDT] = useState(eventToEdit ? formatInputDateTime(eventToEdit.start?.dateTime, eventToEdit.start?.date) : toLocalISOString(defaultStart));
  const [endDT, setEndDT] = useState(eventToEdit ? formatInputDateTime(eventToEdit.end?.dateTime, eventToEdit.end?.date) : toLocalISOString(defaultEnd));
  const [location, setLocation] = useState(eventToEdit?.location || '');
  const [description, setDescription] = useState(eventToEdit?.description || '');
  const [attendees, setAttendees] = useState(eventToEdit?.attendees?.map(a => a.email).join(', ') || '');
  const [createMeet, setCreateMeet] = useState(eventToEdit ? !!eventToEdit.hangoutLink : false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter an event title');
      return;
    }
    setSubmitting(true);
    setError('');

    try {
      const url = isEditing ? `/api/calendar/${eventToEdit.id}` : '/api/calendar';
      const method = isEditing ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: title.trim(),
          startDateTime: startDT,
          endDateTime: endDT,
          allDay,
          location: location.trim(),
          description: description.trim(),
          attendees: attendees.trim(),
          createMeet,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save event');
      onSave();
    } catch (err: any) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10 rounded-3xl shadow-2xl w-[480px] max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <form onSubmit={handleSubmit}>
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-semibold text-lg text-neutral-950 dark:text-neutral-50">{isEditing ? 'Edit Event' : 'New Event'}</h3>
              <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer text-neutral-500 dark:text-[#a1a1a1]">
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Title */}
              <div>
                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1.5">Event title *</label>
                <Input
                  className="rounded-xl h-11 bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-neutral-50"
                  placeholder="e.g. Team standup"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="flex flex-col gap-2.5">
                {/* All day toggle */}
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allDay}
                    onChange={e => setAllDay(e.target.checked)}
                    className="size-4 rounded border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 accent-neutral-900 dark:accent-neutral-100"
                  />
                  <span className="text-sm text-neutral-700 dark:text-neutral-300">All-day event</span>
                </label>

                {/* Google Meet toggle */}
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createMeet}
                    onChange={e => setCreateMeet(e.target.checked)}
                    className="size-4 rounded border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 accent-neutral-900 dark:accent-neutral-100"
                  />
                  <span className="text-sm text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <Video className="size-4 text-neutral-400 dark:text-neutral-500" />
                    Generate Google Meet video link
                  </span>
                </label>
              </div>

              {/* Date / Time */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1.5">Start</label>
                  <Input
                    className="rounded-xl h-11 bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-neutral-50"
                    type={allDay ? 'date' : 'datetime-local'}
                    value={allDay ? startDT.split('T')[0] : startDT}
                    onChange={e => setStartDT(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1.5">End</label>
                  <Input
                    className="rounded-xl h-11 bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-neutral-50"
                    type={allDay ? 'date' : 'datetime-local'}
                    value={allDay ? endDT.split('T')[0] : endDT}
                    onChange={e => setEndDT(e.target.value)}
                  />
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1.5">Location</label>
                <div className="relative">
                  <MapPin className="pointer-events-none top-1/2 size-4 -translate-y-1/2 text-neutral-400 dark:text-neutral-500 absolute left-3" />
                  <Input
                    className="rounded-xl pl-9 h-11 bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-neutral-50"
                    placeholder="Add location"
                    value={location}
                    onChange={e => setLocation(e.target.value)}
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1.5">Description</label>
                <textarea
                  className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-neutral-900/20 dark:focus:ring-white/10 min-h-[80px] text-neutral-900 dark:text-neutral-50"
                  placeholder="Add details about this event"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                />
              </div>

              {/* Attendees */}
              <div>
                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1.5">Guests</label>
                <div className="relative">
                  <Users className="pointer-events-none top-1/2 size-4 -translate-y-1/2 text-neutral-400 dark:text-neutral-500 absolute left-3" />
                  <Input
                    className="rounded-xl pl-9 h-11 bg-white dark:bg-neutral-900 border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-neutral-50"
                    placeholder="Comma-separated emails"
                    value={attendees}
                    onChange={e => setAttendees(e.target.value)}
                  />
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-sm px-4 py-3">
                  {error}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="border-t border-neutral-100 dark:border-white/10 px-6 py-4 flex justify-end gap-3">
            <Button type="button" variant="ghost" className="rounded-xl px-4 dark:text-neutral-50 dark:hover:bg-neutral-800" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-neutral-900 dark:bg-neutral-200 text-neutral-50 dark:text-neutral-900 px-6 gap-2 cursor-pointer hover:bg-neutral-800 dark:hover:bg-neutral-300"
            >
              {submitting && <Loader2 className="size-4 animate-spin" />}
              {submitting 
                ? (isEditing ? 'Saving...' : 'Creating...') 
                : (isEditing ? 'Save Changes' : 'Create Event')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
