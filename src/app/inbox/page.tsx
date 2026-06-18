'use client';

import { useEffect, useState, FormEvent } from 'react';
import {
  CalendarDays, File, Inbox, LogIn, Mail, OctagonAlert,
  Pencil, RefreshCw, Search, Send, Star, Trash2, X, Archive, Sparkles,
  SlidersHorizontal, Sun, Moon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import Link from 'next/link';

interface Email {
  id: string;
  from: string;
  subject: string;
  date: string;
  snippet: string;
  isRead: boolean;
  isStarred?: boolean;
  priority?: 'High' | 'Medium' | 'Low';
}

interface EmailDetail {
  id: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  body: string;
  snippet: string;
  contentType: 'html' | 'text';
  isRead: boolean;
  isStarred?: boolean;
}

function getInitials(from: string) {
  if (!from) return '?';
  const decoded = from.replace(/\\u003C/gi, '<').replace(/\\u003E/gi, '>');
  const name = decoded.replace(/<[^>]+>/g, '').replace(/"/g, '').trim();
  return name.split(' ').slice(0, 2).map((w: string) => w[0]?.toUpperCase() || '').join('') || '?';
}

function getColor(str: string) {
  if (!str) return '#6b7280';
  const colors = ['#f54900', '#009689', '#104e64', '#fe9a00', '#7c3aed', '#0ea5e9', '#e11d48'];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function formatFrom(from: string) {
  if (!from) return '(unknown)';
  const decoded = from.replace(/\\u003C/gi, '<').replace(/\\u003E/gi, '>');
  const match = decoded.match(/^"?([^"<]+)"?\s*</);
  return match ? match[1].trim() : decoded.replace(/<[^>]+>/g, '').trim();
}

function formatDate(date: string) {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatFullDate(date: string) {
  const d = new Date(date);
  if (isNaN(d.getTime())) return date;
  return d.toLocaleString([], { 
    weekday: 'short', month: 'short', day: 'numeric', 
    hour: '2-digit', minute: '2-digit' 
  });
}

export default function App() {
  const [session, setSession] = useState<{ email: string | null } | null>(null);
  const [isGoogleConnected, setIsGoogleConnected] = useState(true);
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [folder, setFolder] = useState('inbox');
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<EmailDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // Theme initialisation & persistence
  useEffect(() => {
    const saved = localStorage.getItem('mailflow_theme') as 'dark' | 'light' | null;
    const isDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    setTheme(isDark ? 'dark' : 'light');
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('mailflow_theme', next);
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  // Advanced Search States
  const [isAdvancedSearchOpen, setIsAdvancedSearchOpen] = useState(false);
  const [advFrom, setAdvFrom] = useState('');
  const [advTo, setAdvTo] = useState('');
  const [advSubject, setAdvSubject] = useState('');
  const [advBody, setAdvBody] = useState('');
  const [advPriority, setAdvPriority] = useState('all');
  const [isAdvancedActive, setIsAdvancedActive] = useState(false);

  // Compose State
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeLoading, setComposeLoading] = useState(false);
  const [composeError, setComposeError] = useState('');

  // Email Action Loading state
  const [actionLoading, setActionLoading] = useState(false);

  const fetchEmails = (targetFolder = folder) => {
    setLoading(true);
    fetch(`/api/emails?folder=${targetFolder}`)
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
            throw new Error(data.error || 'Failed to fetch emails');
          });
        }
        return r.json();
      })
      .then(data => {
        setEmails(data.messages || []);
        setIsGoogleConnected(true);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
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

  const handleSearchSubmit = async (useAdvanced = false) => {
    setLoading(true);
    let url = `/api/emails?folder=${folder}`;
    
    if (useAdvanced) {
      setIsAdvancedActive(true);
      const params = new URLSearchParams();
      if (advFrom) params.append('from', advFrom);
      if (advTo) params.append('to', advTo);
      if (advSubject) params.append('subject', advSubject);
      if (advBody) params.append('body', advBody);
      if (advPriority && advPriority !== 'all') params.append('priority', advPriority);
      url = `/api/emails?${params.toString()}`;
    } else {
      setIsAdvancedActive(false);
      if (search) {
        url = `/api/emails?search=${encodeURIComponent(search)}`;
      }
    }
    
    try {
      const res = await fetch(url);
      const data = await res.json();
      setEmails(data.messages || []);
    } catch (err) {
      console.error('Failed to search:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSession(); fetchEmails(); }, []);

  const handleFolderChange = (newFolder: string) => {
    setFolder(newFolder);
    setSelected(null);
    setDetail(null);
    setIsAdvancedActive(false);
    setSearch('');
    setAdvFrom('');
    setAdvTo('');
    setAdvSubject('');
    setAdvBody('');
    setAdvPriority('all');
    fetchEmails(newFolder);
  };

  const handleSelect = async (id: string) => {
    if (selected === id) {
      setSelected(null);
      setDetail(null);
      return;
    }
    setSelected(id);
    setDetailLoading(true);
    const res = await fetch(`/api/emails/${id}`);
    const data = await res.json();
    setDetail(data);
    setDetailLoading(false);

    // Auto mark as read if it is unread
    const targetEmail = emails.find(e => e.id === id);
    if (targetEmail && !targetEmail.isRead) {
      // Update local state first
      setEmails(prev => prev.map(e => e.id === id ? { ...e, isRead: true } : e));
      
      // Async API call to mark as read
      fetch(`/api/emails/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'read' }),
      }).catch(err => console.error('Failed to mark as read:', err));
    }
  };

  const handleAction = async (action: 'star' | 'unstar' | 'archive' | 'delete') => {
    if (!selected) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/emails/${selected}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error('Action failed');
      
      // Update state locally
      if (action === 'star') {
        setDetail(prev => prev ? { ...prev, isStarred: true } : null);
        setEmails(prev => prev.map(e => e.id === selected ? { ...e, isStarred: true } : e));
      } else if (action === 'unstar') {
        setDetail(prev => prev ? { ...prev, isStarred: false } : null);
        setEmails(prev => prev.map(e => e.id === selected ? { ...e, isStarred: false } : e));
      } else if (action === 'archive' || action === 'delete') {
        // Remove from current list view
        setEmails(prev => prev.filter(e => e.id !== selected));
        setSelected(null);
        setDetail(null);
      }
    } catch (err) {
      console.error(err);
      alert('Failed to perform action');
    } finally {
      setActionLoading(false);
    }
  };

  const handleComposeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!composeTo) {
      setComposeError('Recipient is required');
      return;
    }
    setComposeLoading(true);
    setComposeError('');
    try {
      const res = await fetch('/api/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: composeTo,
          subject: composeSubject,
          body: composeBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send email');
      
      // Reset state and close modal
      setComposeTo('');
      setComposeSubject('');
      setComposeBody('');
      setIsComposeOpen(false);
      
      // If we are currently viewing Sent folder, refresh the list
      if (folder === 'sent') {
        fetchEmails('sent');
      }
    } catch (err: any) {
      setComposeError(err.message || 'Failed to send email');
    } finally {
      setComposeLoading(false);
    }
  };

  const filtered = emails.filter(e => {
    if (isAdvancedActive) return true;
    return e.subject.toLowerCase().includes(search.toLowerCase()) ||
      e.from.toLowerCase().includes(search.toLowerCase());
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.hasAttribute('contenteditable')
      ) {
        return;
      }

      switch (e.key) {
        case 'c':
          e.preventDefault();
          setIsComposeOpen(true);
          break;
        case 'r':
          e.preventDefault();
          if (isAdvancedActive) {
            handleSearchSubmit(true);
          } else if (search) {
            handleSearchSubmit(false);
          } else {
            fetchEmails(folder);
          }
          break;
        case 'Escape':
          e.preventDefault();
          if (isComposeOpen) {
            setIsComposeOpen(false);
          } else if (isAdvancedSearchOpen) {
            setIsAdvancedSearchOpen(false);
          } else if (selected) {
            setSelected(null);
            setDetail(null);
          }
          break;
        case 'j': {
          e.preventDefault();
          const currentIndex = filtered.findIndex(item => item.id === selected);
          if (currentIndex < filtered.length - 1) {
            handleSelect(filtered[currentIndex + 1].id);
          } else if (currentIndex === -1 && filtered.length > 0) {
            handleSelect(filtered[0].id);
          }
          break;
        }
        case 'k': {
          e.preventDefault();
          const currentIndex = filtered.findIndex(item => item.id === selected);
          if (currentIndex > 0) {
            handleSelect(filtered[currentIndex - 1].id);
          }
          break;
        }
        case 's':
          e.preventDefault();
          if (selected) {
            const currentEmail = emails.find(item => item.id === selected);
            if (currentEmail) {
              handleAction(currentEmail.isStarred ? 'unstar' : 'star');
            }
          }
          break;
        case 'e':
        case 'a':
          e.preventDefault();
          if (selected && folder === 'inbox') {
            handleAction('archive');
          }
          break;
        case 'd':
        case 'Delete':
          e.preventDefault();
          if (selected && folder !== 'trash') {
            handleAction('delete');
          }
          break;
        case '1':
        case '2':
        case '3':
        case '4':
        case '5':
        case '6': {
          e.preventDefault();
          const folders = ['inbox', 'starred', 'sent', 'drafts', 'trash', 'spam'];
          const targetFolder = folders[parseInt(e.key) - 1];
          if (targetFolder) {
            handleFolderChange(targetFolder);
          }
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [emails, filtered, folder, selected, isComposeOpen, isAdvancedSearchOpen, isAdvancedActive]);

  const unreadCount = emails.filter(e => !e.isRead).length;

  return (
    <div className="bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 h-screen w-screen flex flex-col overflow-hidden">

      {/* Nav */}
      <nav className="border-b border-neutral-200 dark:border-white/10 flex px-8 py-4 justify-between items-center shrink-0">
        <Link href="/">
          <div className="flex items-center gap-2 cursor-pointer">
            <div className="size-9 rounded-lg bg-neutral-900 dark:bg-neutral-200 text-neutral-50 dark:text-neutral-900 flex justify-center items-center">
              <Mail className="size-5" />
            </div>
            <span className="font-semibold text-neutral-950 dark:text-neutral-50 text-xl tracking-tight">mailflow</span>
          </div>
        </Link>
        <div className="flex items-center gap-3">
          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="size-9 rounded-lg flex items-center justify-center border border-neutral-200 dark:border-white/10 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          {session?.email ? (
            <div className="flex items-center gap-4">
              <span className="text-sm text-neutral-600 dark:text-neutral-400 font-medium">{session.email}</span>
              <a href="/api/auth/logout">
                <Button variant="outline" className="gap-2 border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer">
                  Sign Out
                </Button>
              </a>
            </div>
          ) : (
            <a href="/api/auth/google/connect">
              <Button className="bg-neutral-200 dark:bg-neutral-200 text-neutral-900 gap-2 cursor-pointer">
                <LogIn className="size-4" />
                Connect Gmail
              </Button>
            </a>
          )}
        </div>
      </nav>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">

        {/* Sidebar */}
        <aside className="shrink-0 border-r border-neutral-200 dark:border-white/10 p-6 w-56 flex flex-col overflow-y-auto">
          <Button 
            onClick={() => setIsComposeOpen(true)}
            className="bg-neutral-900 dark:bg-neutral-800 text-neutral-50 mb-6 justify-start gap-2 w-full cursor-pointer hover:bg-neutral-800 dark:hover:bg-neutral-700"
          >
            <Pencil className="size-4" />
            Compose
          </Button>
          <nav className="flex flex-col gap-1">
            <button 
              onClick={() => handleFolderChange('inbox')}
              className={`font-medium rounded-lg text-sm flex px-4 py-2 justify-between items-center w-full transition-colors cursor-pointer ${
                folder === 'inbox' 
                  ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-50' 
                  : 'text-neutral-500 dark:text-[#a1a1a1] hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-50'
              }`}
            >
              <span className="flex items-center gap-3">
                <Inbox className="size-4" />
                Inbox
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-neutral-900 dark:bg-neutral-200 text-neutral-50 dark:text-neutral-900 text-xs px-2 py-0.5">
                  {unreadCount}
                </span>
              )}
            </button>
            <Link href="/calendar">
              <button className="rounded-lg text-neutral-500 dark:text-[#a1a1a1] text-sm flex px-4 py-2 items-center gap-3 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors w-full cursor-pointer">
                <CalendarDays className="size-4" />
                Calendar
              </button>
            </Link>
            {[
              { icon: Star, label: 'Starred', value: 'starred' },
              { icon: Send, label: 'Sent', value: 'sent' },
              { icon: File, label: 'Drafts', value: 'drafts' },
              { icon: Trash2, label: 'Trash', value: 'trash' },
              { icon: OctagonAlert, label: 'Spam', value: 'spam' },
            ].map(({ icon: Icon, label, value }) => (
              <button 
                key={label} 
                onClick={() => handleFolderChange(value)}
                className={`rounded-lg text-sm flex px-4 py-2 items-center gap-3 transition-colors w-full cursor-pointer ${
                  folder === value 
                    ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-50 font-medium' 
                    : 'text-neutral-500 dark:text-[#a1a1a1] hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-50'
                }`}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
            <Link href="/assistant">
              <button className="rounded-lg text-neutral-500 dark:text-[#a1a1a1] text-sm flex px-4 py-2 items-center gap-3 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors w-full cursor-pointer mt-1">
                <Sparkles className="size-4 text-purple-600" />
                AI Assistant
              </button>
            </Link>
          </nav>
          
          <div className="mt-auto pt-6 border-t border-neutral-200 dark:border-white/10">
            <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider block mb-2">
              Shortcuts
            </span>
            <div className="grid grid-cols-2 gap-y-2 gap-x-1 text-[11px] text-neutral-500 dark:text-[#a1a1a1]">
              <div className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/10 rounded text-[10px] font-mono text-neutral-800 dark:text-neutral-300">c</kbd>
                <span>Compose</span>
              </div>
              <div className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/10 rounded text-[10px] font-mono text-neutral-800 dark:text-neutral-300">r</kbd>
                <span>Refresh</span>
              </div>
              <div className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/10 rounded text-[10px] font-mono text-neutral-800 dark:text-neutral-300">j</kbd>/
                <kbd className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/10 rounded text-[10px] font-mono text-neutral-800 dark:text-neutral-300">k</kbd>
                <span>Nav</span>
              </div>
              <div className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/10 rounded text-[10px] font-mono text-neutral-800 dark:text-neutral-300">s</kbd>
                <span>Star</span>
              </div>
              <div className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/10 rounded text-[10px] font-mono text-neutral-800 dark:text-neutral-300">e</kbd>
                <span>Archive</span>
              </div>
              <div className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/10 rounded text-[10px] font-mono text-neutral-800 dark:text-neutral-300">d</kbd>
                <span>Delete</span>
              </div>
              <div className="flex items-center gap-1 col-span-2">
                <kbd className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-white/10 rounded text-[10px] font-mono text-neutral-800 dark:text-neutral-300">1-6</kbd>
                <span>Folders</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Email List */}
        <div className={`flex flex-col overflow-hidden border-r border-neutral-200 dark:border-white/10 transition-all duration-300 ${selected ? 'w-80' : 'flex-1'}`}>
          <div className="p-6 pb-4 shrink-0">
            <div className="flex justify-between items-center gap-4 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-semibold text-neutral-950 dark:text-neutral-50 text-xl tracking-tight capitalize">
                    {isAdvancedActive ? 'Search Results' : folder}
                  </h1>
                  {isAdvancedActive && (
                    <button 
                      onClick={() => {
                        setIsAdvancedActive(false);
                        setAdvFrom('');
                        setAdvTo('');
                        setAdvSubject('');
                        setAdvBody('');
                        setAdvPriority('all');
                        fetchEmails(folder);
                      }}
                      className="text-blue-500 hover:text-blue-700 text-xs font-medium cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <p className="text-neutral-500 dark:text-[#a1a1a1] text-xs">
                  {loading ? 'Loading...' : `${filtered.length} messages`}
                </p>
              </div>
              <div className="flex items-center gap-2 relative">
                {!selected && (
                  <div className="flex items-center gap-1.5 relative">
                    <div className="relative">
                      <Search className="top-1/2 size-4 -translate-y-1/2 text-neutral-500 dark:text-[#a1a1a1] absolute left-3" />
                      <Input
                        className="pl-9 pr-8 w-44 bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-50 border-neutral-200 dark:border-white/10"
                        placeholder="Search"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            handleSearchSubmit(false);
                          }
                        }}
                      />
                      {search && (
                        <button
                          type="button"
                          onClick={() => { setSearch(''); fetchEmails(folder); }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                    
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => setIsAdvancedSearchOpen(!isAdvancedSearchOpen)}
                      className={isAdvancedSearchOpen ? 'bg-neutral-100 dark:bg-neutral-800 border-neutral-300 dark:border-white/10' : 'dark:border-white/10 dark:text-neutral-300 dark:hover:bg-neutral-800'}
                      title="Advanced Search"
                    >
                      <SlidersHorizontal className="size-4" />
                    </Button>
                    
                    {isAdvancedSearchOpen && (
                      <div className="absolute right-0 top-12 z-40 bg-white dark:bg-neutral-900 rounded-xl shadow-xl border border-neutral-200 dark:border-white/10 p-4 w-72 flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-150">
                        <div className="flex justify-between items-center pb-2 border-b border-neutral-100 dark:border-white/10">
                          <span className="font-semibold text-xs text-neutral-700 dark:text-neutral-200">Advanced Search</span>
                          <button 
                            type="button"
                            onClick={() => setIsAdvancedSearchOpen(false)}
                            className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                          >
                            <X className="size-4" />
                          </button>
                        </div>
                        
                        <div className="flex flex-col gap-2">
                          <div>
                            <label className="text-[10px] font-medium text-neutral-400">From</label>
                            <Input 
                              className="h-8 text-xs mt-0.5 dark:bg-neutral-800 dark:border-white/10 dark:text-neutral-50" 
                              placeholder="Sender email"
                              value={advFrom}
                              onChange={e => setAdvFrom(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-neutral-400">To</label>
                            <Input 
                              className="h-8 text-xs mt-0.5 dark:bg-neutral-800 dark:border-white/10 dark:text-neutral-50" 
                              placeholder="Recipient email"
                              value={advTo}
                              onChange={e => setAdvTo(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-neutral-400">Subject</label>
                            <Input 
                              className="h-8 text-xs mt-0.5 dark:bg-neutral-800 dark:border-white/10 dark:text-neutral-50" 
                              placeholder="Subject contains"
                              value={advSubject}
                              onChange={e => setAdvSubject(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-neutral-400">Keywords (Body)</label>
                            <Input 
                              className="h-8 text-xs mt-0.5 dark:bg-neutral-800 dark:border-white/10 dark:text-neutral-50" 
                              placeholder="Body contains"
                              value={advBody}
                              onChange={e => setAdvBody(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-neutral-400">Priority</label>
                            <select 
                              className="w-full h-8 text-xs mt-0.5 px-2 border border-neutral-200 dark:border-white/10 rounded-lg bg-white dark:bg-neutral-800 dark:text-neutral-50 focus:outline-none focus:ring-1 focus:ring-neutral-950"
                              value={advPriority}
                              onChange={e => setAdvPriority(e.target.value)}
                            >
                              <option value="all">All Priorities</option>
                              <option value="High">High</option>
                              <option value="Medium">Medium</option>
                              <option value="Low">Low</option>
                            </select>
                          </div>
                        </div>
                        
                        <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100 dark:border-white/10 mt-1">
                          <Button 
                            size="sm" 
                            type="button"
                            variant="ghost" 
                            className="h-7 text-xs dark:text-neutral-300 dark:hover:bg-neutral-800"
                            onClick={() => {
                              setAdvFrom('');
                              setAdvTo('');
                              setAdvSubject('');
                              setAdvBody('');
                              setAdvPriority('all');
                            }}
                          >
                            Clear
                          </Button>
                          <Button 
                            size="sm" 
                            type="button"
                            className="h-7 text-xs bg-neutral-900 text-neutral-50"
                            onClick={() => {
                              setIsAdvancedSearchOpen(false);
                              handleSearchSubmit(true);
                            }}
                          >
                            Search
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                
                <Button size="icon" variant="outline" className="dark:border-white/10 dark:text-neutral-300 dark:hover:bg-neutral-800" onClick={() => {
                  if (isAdvancedActive) {
                    handleSearchSubmit(true);
                  } else if (search) {
                    handleSearchSubmit(false);
                  } else {
                    fetchEmails(folder);
                  }
                }}>
                  <RefreshCw className="size-4" />
                </Button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col justify-start">
            {loading ? (
              <div className="p-8 text-center text-neutral-500 dark:text-[#a1a1a1] text-sm">Loading...</div>
            ) : !isGoogleConnected ? (
              <div className="p-8 text-center max-w-sm mx-auto my-auto flex flex-col items-center gap-4">
                <div className="size-12 rounded-full bg-red-50 dark:bg-red-900/30 text-red-500 flex justify-center items-center shrink-0">
                  <Mail className="size-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-semibold text-sm text-neutral-900 dark:text-neutral-50">Connect your Google Account</h3>
                  <p className="text-xs text-neutral-500 dark:text-[#a1a1a1] leading-normal">
                    This account is not yet connected to Google. Link your Gmail to view and organize your conversations.
                  </p>
                </div>
                <a href="/api/auth/google/connect">
                  <Button className="bg-neutral-900 text-neutral-50 hover:bg-neutral-800 text-xs px-4 h-9 rounded-xl cursor-pointer">
                    Connect Gmail
                  </Button>
                </a>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center text-neutral-500 dark:text-[#a1a1a1] text-sm">No emails found.</div>
            ) : (
              filtered.map((email, idx) => (
                <div
                  key={email.id}
                  onClick={() => handleSelect(email.id)}
                  className={`flex p-4 items-start gap-3 cursor-pointer border-b border-neutral-100 dark:border-white/10 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/40 ${
                    !email.isRead ? 'bg-neutral-50/80 dark:bg-neutral-800/40 font-semibold text-neutral-950 dark:text-neutral-50' : 'text-neutral-700 dark:text-neutral-300'
                  } ${selected === email.id ? 'bg-blue-50 dark:bg-neutral-800 border-l-2 border-l-blue-500' : ''}`}
                >
                  <div
                    className="size-9 shrink-0 font-medium rounded-full text-neutral-50 dark:text-neutral-900 text-xs flex justify-center items-center"
                    style={{ background: getColor(email.from) }}
                  >
                    {getInitials(email.from)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between items-center gap-1 mb-0.5">
                      <span className={`truncate text-sm ${!email.isRead ? 'font-semibold text-neutral-950 dark:text-neutral-50' : 'font-medium text-neutral-700 dark:text-neutral-300'}`}>
                        {formatFrom(email.from) || '(unknown)'}
                      </span>
                      <span className="shrink-0 text-neutral-400 dark:text-[#a1a1a1] text-xs">
                        {formatDate(email.date)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 justify-between">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className={`truncate text-xs ${!email.isRead ? 'font-semibold text-neutral-900 dark:text-neutral-50' : 'text-neutral-500 dark:text-[#a1a1a1]'}`}>
                          {email.subject || '(no subject)'}
                        </p>
                        {email.priority && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium shrink-0 leading-none ${
                            email.priority === 'High'
                              ? 'bg-red-50 dark:bg-red-900/30 text-red-600 border border-red-100 dark:border-red-800'
                              : email.priority === 'Medium'
                              ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-600 border border-amber-100 dark:border-amber-800'
                              : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-500 border border-neutral-100 dark:border-white/10'
                          }`}>
                            {email.priority}
                          </span>
                        )}
                      </div>
                      {email.isStarred && (
                        <Star className="size-3 fill-yellow-400 text-yellow-400 shrink-0" />
                      )}
                    </div>
                    {!selected && (
                      <p className="truncate text-xs text-neutral-400 dark:text-[#a1a1a1] mt-0.5">
                        {email.snippet}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Detail Panel */}
        {selected && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {detailLoading ? (
              <div className="flex-1 flex items-center justify-center text-neutral-400 dark:text-[#a1a1a1] text-sm">
                Loading email...
              </div>
            ) : detail ? (
              <>
                {/* Detail Header */}
                <div className="p-6 border-b border-neutral-200 dark:border-white/10 shrink-0">
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <h2 className="font-semibold text-xl leading-tight text-neutral-900 dark:text-neutral-50">
                      {detail.subject || '(no subject)'}
                    </h2>
                    
                    {/* Detail Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={actionLoading}
                        onClick={() => handleAction(detail.isStarred ? 'unstar' : 'star')}
                        title={detail.isStarred ? 'Unstar' : 'Star'}
                        className="dark:hover:bg-neutral-800"
                      >
                        <Star className={`size-4 ${detail.isStarred ? 'fill-yellow-400 text-yellow-400' : 'text-neutral-500'}`} />
                      </Button>

                      {folder === 'inbox' && (
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={actionLoading}
                          onClick={() => handleAction('archive')}
                          title="Archive"
                          className="dark:hover:bg-neutral-800"
                        >
                          <Archive className="size-4 text-neutral-500" />
                        </Button>
                      )}

                      {folder !== 'trash' && (
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={actionLoading}
                          onClick={() => handleAction('delete')}
                          title="Delete"
                          className="hover:text-red-600 dark:hover:bg-neutral-800"
                        >
                          <Trash2 className="size-4 text-neutral-500 hover:text-red-600" />
                        </Button>
                      )}

                      <div className="h-4 w-[1px] bg-neutral-200 dark:bg-white/10 mx-1" />

                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => { setSelected(null); setDetail(null); }}
                        className="dark:hover:bg-neutral-800 dark:text-neutral-300"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <div
                      className="size-9 shrink-0 font-medium rounded-full text-neutral-50 dark:text-neutral-900 text-xs flex justify-center items-center"
                      style={{ background: getColor(detail.from) }}
                    >
                      {getInitials(detail.from)}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-neutral-900 dark:text-neutral-50">{formatFrom(detail.from)}</p>
                      <p className="text-xs text-neutral-500 dark:text-[#a1a1a1]">
                        To: {detail.to} · {formatFullDate(detail.date)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Detail Body */}
                <div className="flex-1 overflow-y-auto p-6 bg-neutral-50/50 dark:bg-neutral-950">
                  {detail.contentType === 'html' ? (
                    <iframe
                      srcDoc={detail.body}
                      className="w-full h-full border-0 min-h-[600px] bg-white rounded-lg shadow-sm border border-neutral-100 dark:border-white/10"
                      sandbox="allow-same-origin"
                      title="email-body"
                    />
                  ) : (
                    <div className="text-neutral-700 dark:text-neutral-200 whitespace-pre-wrap text-sm leading-relaxed p-6 bg-white dark:bg-neutral-900 rounded-lg shadow-sm border border-neutral-100 dark:border-white/10">
                      {detail.body || detail.snippet || 'No content'}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        )}
      </div>

      {/* Compose Modal */}
      {isComposeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white dark:bg-neutral-900 rounded-xl shadow-2xl border border-neutral-200 dark:border-white/10 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center px-6 py-4 bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-100 dark:border-white/10">
              <span className="font-semibold text-neutral-900 dark:text-neutral-50 flex items-center gap-2">
                <Pencil className="size-4" /> New Message
              </span>
              <button 
                onClick={() => setIsComposeOpen(false)}
                className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 transition-colors cursor-pointer"
              >
                <X className="size-5" />
              </button>
            </div>
            
            <form onSubmit={handleComposeSubmit} className="p-6 flex flex-col gap-4">
              {composeError && (
                <div className="bg-red-50 dark:bg-red-900/30 text-red-600 text-xs px-3 py-2 rounded-lg border border-red-100 dark:border-red-800">
                  {composeError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">To</label>
                <Input
                  type="email"
                  placeholder="recipient@example.com"
                  value={composeTo}
                  onChange={e => setComposeTo(e.target.value)}
                  required
                  className="w-full dark:bg-neutral-800 dark:border-white/10 dark:text-neutral-50"
                />
              </div>
              
              <div>
                <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">Subject</label>
                <Input
                  type="text"
                  placeholder="Subject"
                  value={composeSubject}
                  onChange={e => setComposeSubject(e.target.value)}
                  className="w-full dark:bg-neutral-800 dark:border-white/10 dark:text-neutral-50"
                />
              </div>
              
              <div className="flex-1 min-h-[200px] flex flex-col">
                <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">Body</label>
                <textarea
                  value={composeBody}
                  onChange={e => setComposeBody(e.target.value)}
                  placeholder="Write your email here..."
                  className="flex-1 w-full min-h-[160px] p-3 text-sm border border-neutral-200 dark:border-white/10 rounded-lg bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50 focus:outline-none focus:ring-1 focus:ring-neutral-950 resize-none"
                />
              </div>
              
              <div className="flex justify-end gap-3 pt-2 border-t border-neutral-100 dark:border-white/10 mt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsComposeOpen(false)}
                  disabled={composeLoading}
                  className="dark:border-white/10 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={composeLoading}
                  className="bg-neutral-900 text-neutral-50 flex items-center gap-2"
                >
                  {composeLoading ? 'Sending...' : 'Send'}
                  <Send className="size-4" />
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}