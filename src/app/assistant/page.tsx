'use client';

import { useEffect, useState } from 'react';
import {
  LogIn,
  LogOut,
  Mic,
  Pencil,
  Sparkles,
  Plus,
  Trash2,
  MessageSquare,
  Bot,
  Mail,
  ArrowUp,
  Sun,
  Moon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from 'next/link';

interface Message {
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: string;
}

export default function AssistantPage() {
  const [session, setSession] = useState<{ email: string | null } | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const savedTheme = localStorage.getItem('mailflow_theme') as 'dark' | 'light' | null;
    const isDark = savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches);
    setTheme(isDark ? 'dark' : 'light');
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('mailflow_theme', nextTheme);
    if (nextTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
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

  // Load chat history from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('mailflow_assistant_chats');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setSessions(parsed);
        if (parsed.length > 0) {
          setActiveSessionId(parsed[0].id);
        }
      } catch (e) {
        console.error('Failed to parse chats', e);
      }
    } else {
      // Create initial default session
      const newSession: ChatSession = {
        id: Math.random().toString(36).substring(2, 9),
        title: 'New Chat',
        messages: [],
        createdAt: new Date().toISOString(),
      };
      setSessions([newSession]);
      setActiveSessionId(newSession.id);
      localStorage.setItem('mailflow_assistant_chats', JSON.stringify([newSession]));
    }
  }, []);

  // Save sessions to localStorage whenever they change
  const saveSessions = (updated: ChatSession[]) => {
    setSessions(updated);
    localStorage.setItem('mailflow_assistant_chats', JSON.stringify(updated));
  };

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];

  const handleNewChat = () => {
    const newSession: ChatSession = {
      id: Math.random().toString(36).substring(2, 9),
      title: 'New Chat',
      messages: [],
      createdAt: new Date().toISOString(),
    };
    const updated = [newSession, ...sessions];
    saveSessions(updated);
    setActiveSessionId(newSession.id);
    setInputText('');
  };

  const handleDeleteChat = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = sessions.filter(s => s.id !== id);
    saveSessions(updated);
    if (updated.length === 0) {
      const defaultSession: ChatSession = {
        id: Math.random().toString(36).substring(2, 9),
        title: 'New Chat',
        messages: [],
        createdAt: new Date().toISOString(),
      };
      saveSessions([defaultSession]);
      setActiveSessionId(defaultSession.id);
    } else if (activeSessionId === id) {
      setActiveSessionId(updated[0].id);
    }
  };

  const handleSend = async (customPrompt?: string) => {
    const textToSend = (customPrompt || inputText).trim();
    if (!textToSend || !activeSessionId) return;

    // Construct the user message
    const userMsg: Message = {
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toISOString(),
    };

    // Update session locally first
    const updatedMessages = [...(activeSession.messages || []), userMsg];
    
    // Auto title generation if it's the first message
    const newTitle = activeSession.messages.length === 0 
      ? (textToSend.length > 30 ? textToSend.substring(0, 30) + '...' : textToSend)
      : activeSession.title;

    const updatedSessions = sessions.map(s => 
      s.id === activeSessionId 
        ? { ...s, messages: updatedMessages, title: newTitle } 
        : s
    );
    saveSessions(updatedSessions);
    setInputText('');
    setLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: textToSend }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');

      // Add AI Response to the chat thread
      const aiMsg: Message = {
        sender: 'ai',
        text: data.response,
        timestamp: new Date().toISOString(),
      };

      const finalSessions = updatedSessions.map(s => 
        s.id === activeSessionId 
          ? { ...s, messages: [...updatedMessages, aiMsg] } 
          : s
      );
      saveSessions(finalSessions);
    } catch (err: any) {
      const errorMsg: Message = {
        sender: 'ai',
        text: `Error: ${err.message || 'Something went wrong. Please try again.'}`,
        timestamp: new Date().toISOString(),
      };
      const finalSessions = updatedSessions.map(s => 
        s.id === activeSessionId 
          ? { ...s, messages: [...updatedMessages, errorMsg] } 
          : s
      );
      saveSessions(finalSessions);
    } finally {
      setLoading(false);
    }
  };

  const displayMessages = activeSession?.messages && activeSession.messages.length > 0
    ? activeSession.messages
    : [
        {
          sender: 'ai' as const,
          text: 'Good morning. I can help you triage your inbox, draft replies, or summarize long email threads.',
          timestamp: new Date().toISOString(),
        }
      ];

  return (
    <div className="bg-neutral-50 dark:bg-[#070708] text-neutral-900 dark:text-neutral-100 min-h-screen w-screen flex flex-col overflow-x-hidden font-sans transition-colors duration-200">
      
      {/* Header */}
      <header className="bg-white dark:bg-[#070708] border-b border-neutral-200 dark:border-white/[0.06] flex px-8 py-3.5 justify-between items-center shrink-0 transition-colors duration-200">
        <div className="flex items-center gap-3">
          <Link href="/">
            <div className="bg-neutral-100 dark:bg-[#0f0f10] border border-neutral-200 dark:border-white/[0.08] hover:bg-neutral-200 dark:hover:bg-neutral-900 px-4 py-2.5 rounded-2xl flex items-center gap-2 cursor-pointer transition-colors">
              <div className="size-5 rounded-lg bg-emerald-500/20 text-[#00b074] flex justify-center items-center">
                <Mail className="size-3" />
              </div>
              <span className="font-semibold text-sm tracking-tight text-neutral-800 dark:text-white">mailflow</span>
            </div>
          </Link>
        </div>
        
        <div className="flex items-center gap-4">
          {/* Theme Toggle Button */}
          <Button
            onClick={toggleTheme}
            variant="ghost"
            className="size-9 p-0 rounded-xl border border-neutral-200 dark:border-white/[0.08] hover:bg-neutral-100 dark:hover:bg-white/[0.04] text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>

          <Link href="/inbox">
            <Button
              className="font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white text-xs leading-5 px-4 py-2 gap-2 cursor-pointer transition-colors"
              variant="ghost"
            >
              Go back to Inbox
            </Button>
          </Link>
          
          {session?.email ? (
            <div className="flex items-center gap-3">
              <div className="bg-neutral-100 dark:bg-[#0f0f10] border border-neutral-200 dark:border-white/[0.08] px-3.5 py-2 rounded-2xl text-neutral-700 dark:text-neutral-300 text-xs font-medium flex items-center gap-2">
                <div className="size-1.5 rounded-full bg-[#00b074] animate-pulse" />
                {session.email}
              </div>
              <a href="/api/auth/logout">
                <Button 
                  variant="outline" 
                  className="font-medium rounded-2xl border border-neutral-200 dark:border-white/[0.08] bg-transparent text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-white/[0.04] text-xs px-4 py-2.5 gap-2 cursor-pointer flex items-center transition-all"
                >
                  <LogOut className="size-3.5" />
                  Sign Out
                </Button>
              </a>
            </div>
          ) : (
            <a href="/api/auth/google/connect">
              <Button
                className="font-medium rounded-2xl border border-neutral-200 dark:border-white/[0.08] bg-transparent text-neutral-700 dark:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.04] text-xs px-4 py-2.5 gap-2 cursor-pointer flex items-center transition-all"
                variant="outline"
              >
                <LogIn className="size-3.5" />
                Connect Gmail
              </Button>
            </a>
          )}
        </div>
      </header>

      {/* Main Body */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left Sidebar - Chat History */}
        <aside className="w-80 border-r border-neutral-200 dark:border-white/[0.06] p-6 flex flex-col shrink-0 overflow-y-auto bg-neutral-50 dark:bg-[#070708] transition-colors duration-200">
          <Button
            onClick={handleNewChat}
            className="bg-white dark:bg-transparent hover:bg-neutral-100 dark:hover:bg-white/[0.04] text-neutral-800 dark:text-white mb-6 justify-center gap-2 w-full py-5 rounded-2xl border border-neutral-200 dark:border-white/[0.08] font-medium text-sm cursor-pointer transition-all flex items-center shadow-sm"
          >
            <Plus className="size-4 text-emerald-500" />
            New Chat
          </Button>

          <h2 className="text-[10px] font-bold text-neutral-500 dark:text-neutral-500 uppercase tracking-wider mb-4 px-2">
            Chat History
          </h2>

          <div className="flex-1 flex flex-col gap-2 overflow-y-auto">
            {sessions.map(s => {
              const isActive = activeSessionId === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    setActiveSessionId(s.id);
                    setInputText('');
                  }}
                  className={`group flex items-center justify-between text-left px-4 py-3.5 rounded-2xl transition-all cursor-pointer text-sm border ${
                    isActive
                      ? 'bg-white dark:bg-[#121213] text-neutral-900 dark:text-white border-neutral-200 dark:border-white/[0.08] font-medium shadow-sm'
                      : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/[0.01] hover:text-neutral-900 dark:hover:text-neutral-200 border-transparent'
                  }`}
                >
                  <span className="truncate flex items-center gap-2.5">
                    <MessageSquare className={`size-4 shrink-0 ${isActive ? 'text-[#00b074]' : 'text-neutral-500'}`} />
                    {s.title}
                  </span>
                  <Trash2
                    onClick={(e) => handleDeleteChat(s.id, e)}
                    className="size-4 opacity-0 group-hover:opacity-100 hover:text-red-500 transition-opacity shrink-0 ml-2 text-neutral-500"
                  />
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Content Area */}
        <main className="flex-1 flex px-8 py-12 justify-center items-start overflow-y-auto bg-neutral-50 dark:bg-[#070708] transition-colors duration-200">
          <div className="max-w-[960px] w-full">
            
            {/* AI Assistant Container Card */}
            <div className="rounded-[32px] bg-white dark:bg-[#121213] border border-neutral-200 dark:border-white/[0.08] p-8 flex flex-col gap-6 shadow-[0_20px_50px_rgba(0,0,0,0.04)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.6)] transition-all duration-200">
              
              {/* Card Header Section */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  {/* Robot green icon box */}
                  <div className="size-12 rounded-2xl bg-[#00b074]/10 border border-[#00b074]/20 flex justify-center items-center shrink-0">
                    <Bot className="size-6 text-[#00b074]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="font-semibold text-xl text-neutral-900 dark:text-white tracking-tight">AI Assistant</h1>
                      <span className="bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 text-[10px] font-medium px-2 py-0.5 rounded-full border border-neutral-200 dark:border-white/[0.04]">
                        Connected
                      </span>
                    </div>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed max-w-xl">
                      Your inbox copilot for drafting replies, summarizing threads, and keeping follow-ups on track.
                    </p>
                  </div>
                </div>

                {/* Right badge: Smart suggestions enabled */}
                <div className="self-start sm:self-center shrink-0 bg-[#00b074]/10 border border-[#00b074]/20 text-[#00b074] text-[11px] px-3.5 py-1.5 rounded-full flex items-center gap-1.5 font-medium">
                  <Sparkles className="size-3.5 text-[#00b074]" />
                  Smart suggestions enabled
                </div>
              </div>

              {/* Conversation Box */}
              <div className="rounded-2xl bg-neutral-100 dark:bg-[#070708] border border-neutral-200 dark:border-white/[0.06] p-6 flex flex-col gap-4 shadow-inner transition-colors duration-200">
                {/* Inner Header */}
                <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-white/[0.04]">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="size-4 text-[#00b074]" />
                    <span className="font-semibold text-sm text-neutral-900 dark:text-white tracking-wide">Conversation</span>
                  </div>
                  <span className="text-xs text-neutral-500 font-medium">Today</span>
                </div>

                {/* Messages list */}
                <div className="flex flex-col gap-4 min-h-[300px] max-h-[420px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-neutral-800">
                  {displayMessages.map((msg, idx) => {
                    const isUser = msg.sender === 'user';
                    return (
                      <div
                        key={idx}
                        className={`flex max-w-[80%] ${isUser ? 'self-end' : 'self-start'}`}
                      >
                        <div
                          className={`rounded-[20px] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                            isUser
                              ? 'bg-[#00b074] text-[#022a1b] rounded-tr-[4px] font-medium shadow-sm'
                              : 'bg-white dark:bg-[#1e1e1f] text-neutral-800 dark:text-neutral-200 rounded-tl-[4px] border border-neutral-200/80 dark:border-transparent shadow-sm'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })}
                  
                  {loading && (
                    <div className="flex max-w-[80%] self-start">
                      <div className="bg-white dark:bg-[#1e1e1f] text-neutral-500 dark:text-neutral-400 rounded-tl-[4px] px-4 py-3 text-sm leading-relaxed border border-neutral-200/80 dark:border-transparent shadow-sm animate-pulse flex items-center gap-2">
                        <Sparkles className="size-4 text-[#00b074] animate-spin shrink-0" />
                        Thinking...
                      </div>
                    </div>
                  )}
                </div>

                {/* Input Bar */}
                <div className="border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-transparent rounded-2xl px-4 py-3 flex items-center gap-3 mt-2 focus-within:border-[#00b074]/50 transition-all">
                  <Pencil className="size-4 text-neutral-500 shrink-0" />
                  <textarea
                    value={inputText}
                    onChange={e => setInputText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="Ask the assistant to draft, summarize, or prioritize..."
                    className="flex-1 bg-transparent text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 border-0 outline-none resize-none h-6 text-sm focus:ring-0 focus:outline-none py-0.5 px-0"
                    disabled={loading}
                    rows={1}
                  />
                  <Mic className="size-4 text-neutral-500 hover:text-neutral-700 dark:hover:text-white cursor-pointer transition-colors shrink-0" />
                  <button
                    onClick={() => handleSend()}
                    disabled={loading || !inputText.trim()}
                    className="bg-[#00b074] hover:bg-[#00c985] text-[#022a1b] size-8 rounded-full flex justify-center items-center shrink-0 transition-colors disabled:opacity-40 cursor-pointer shadow-md"
                  >
                    <ArrowUp className="size-4 text-[#022a1b] stroke-[3px]" />
                  </button>
                </div>
              </div>

            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
