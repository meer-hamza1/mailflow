'use client';

import { useEffect, useState } from 'react';
import {
  Mail, CalendarDays, Sparkles, ArrowRight, Shield, Zap, Search,
  Inbox, Send, Star, Archive, ChevronRight, Check, Globe,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';

export default function LandingPage() {
  const [session, setSession] = useState<{ email: string | null } | null>(null);
  const [loading, setLoading] = useState(true);

   const [isYearly, setIsYearly] = useState(false);
  useEffect(() => {
    fetch('/api/auth/session')
      .then(r => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(data => setSession(data))
      .catch(() => setSession({ email: null }))
      .finally(() => setLoading(false));
  }, []);

  const isLoggedIn = session?.email && session.email !== null;

  return (
    <div className="bg-white dark:bg-[#070708] text-neutral-950 dark:text-neutral-50 transition-colors min-h-screen overflow-x-hidden">
      {/* Decorative gradient blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full bg-gradient-to-br from-violet-100/60 via-blue-50/40 to-transparent blur-3xl" />
        <div className="absolute top-1/3 -left-40 w-[500px] h-[500px] rounded-full bg-gradient-to-tr from-amber-50/50 via-rose-50/30 to-transparent blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] rounded-full bg-gradient-to-tl from-emerald-50/40 via-cyan-50/20 to-transparent blur-3xl" />
      </div>

      {/* ─── NAVBAR ─── */}
      <nav className="sticky top-0 z-50 backdrop-blur-xl bg-white/80 dark:bg-[#070708]/80 border-b border-neutral-200/60 dark:border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex justify-between items-center">
          <Link href="/">
            <div className="flex items-center gap-2.5 cursor-pointer">
              <div className="size-9 rounded-xl bg-neutral-900 text-white flex justify-center items-center shadow-md">
                <Mail className="size-5" />
              </div>
              <span className="font-bold text-xl tracking-tight">mailflow</span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            {loading ? (
              <div className="h-10 w-24 bg-neutral-100 rounded-xl animate-pulse" />
            ) : isLoggedIn ? (
              <>
                <span className="text-sm text-neutral-500 hidden sm:inline">{session?.email}</span>
                <Link href="/inbox">
                  <Button className="bg-neutral-900 text-white hover:bg-neutral-800 rounded-xl gap-2 cursor-pointer shadow-sm transition-all hover:shadow-md">
                    Go to Inbox
                    <ArrowRight className="size-4" />
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" className="text-neutral-600 hover:text-neutral-900 cursor-pointer rounded-xl">
                    Login
                  </Button>
                </Link>
                <Link href="/login">
                  <Button className="bg-neutral-900 text-white hover:bg-neutral-800 rounded-xl cursor-pointer shadow-sm transition-all hover:shadow-md">
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* ─── HERO ─── */}
      <section className="max-w-6xl mx-auto px-6 pt-24 pb-20 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-50 border border-violet-100 text-violet-700 text-xs font-semibold mb-8 shadow-sm">
          <Sparkles className="size-3.5" />
          AI-Powered Email Management
        </div>

        <h1 className="text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.08] max-w-4xl mx-auto">
          Your email,{' '}
          <span className="bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 bg-clip-text text-transparent">
            reimagined
          </span>
        </h1>

        <p className="text-neutral-500 text-lg sm:text-xl max-w-2xl mx-auto mt-6 leading-relaxed">
          Mailflow combines your Gmail inbox, Google Calendar, and an AI assistant into one 
          beautiful workspace. Stay organized, reply faster, and never miss what matters.
        </p>

        <div className="flex flex-col sm:flex-row justify-center items-center gap-4 mt-10">
          {isLoggedIn ? (
            <Link href="/inbox">
              <Button className="bg-neutral-900 text-white hover:bg-neutral-800 h-13 px-8 text-base rounded-2xl cursor-pointer shadow-lg hover:shadow-xl transition-all gap-2 font-semibold">
                Open Your Inbox
                <ArrowRight className="size-5" />
              </Button>
            </Link>
          ) : (
            <>
              <Link href="/login">
                <Button className="bg-neutral-900 text-white hover:bg-neutral-800 h-13 px-8 text-base rounded-2xl cursor-pointer shadow-lg hover:shadow-xl transition-all gap-2 font-semibold">
                  Start for Free
                  <ArrowRight className="size-5" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" className="h-13 px-8 text-base rounded-2xl cursor-pointer border-neutral-200 text-neutral-700 hover:bg-neutral-50 gap-2 font-medium">
                  <Globe className="size-5" />
                  Sign in with Google
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Trust indicators */}
        <div className="flex justify-center items-center gap-6 mt-12 text-xs text-neutral-400 font-medium">
          <div className="flex items-center gap-1.5">
            <Shield className="size-3.5" />
            Secure & Private
          </div>
          <div className="h-3 w-px bg-neutral-200" />
          <div className="flex items-center gap-1.5">
            <Zap className="size-3.5" />
            Lightning Fast
          </div>
          <div className="h-3 w-px bg-neutral-200" />
          <div className="flex items-center gap-1.5">
            <Check className="size-3.5" />
            Free to Use
          </div>
        </div>
      </section>

      {/* ─── APP PREVIEW ─── */}
      <section className="max-w-5xl mx-auto px-6 pb-24">
        <div className="rounded-2xl border border-neutral-200 bg-white shadow-2xl shadow-neutral-200/40 overflow-hidden">
          {/* Fake browser bar */}
          <div className="bg-neutral-50 border-b border-neutral-200 px-4 py-3 flex items-center gap-2">
            <div className="flex gap-1.5">
              <div className="size-3 rounded-full bg-red-400" />
              <div className="size-3 rounded-full bg-yellow-400" />
              <div className="size-3 rounded-full bg-green-400" />
            </div>
            <div className="flex-1 flex justify-center">
              <div className="bg-white border border-neutral-200 rounded-lg px-4 py-1 text-xs text-neutral-400 w-64 text-center">
                mailflow.app
              </div>
            </div>
          </div>

          {/* App preview content */}
          <div className="flex h-80">
            {/* Sidebar mock */}
            <div className="w-48 border-r border-neutral-100 p-4 hidden sm:block">
              <div className="bg-neutral-900 text-white text-xs rounded-lg px-3 py-2 mb-3 flex items-center gap-2 font-medium">
                <Mail className="size-3.5" />
                Compose
              </div>
              {[
                { icon: Inbox, label: 'Inbox', badge: '12', active: true },
                { icon: CalendarDays, label: 'Calendar', active: false },
                { icon: Star, label: 'Starred', active: false },
                { icon: Send, label: 'Sent', active: false },
                { icon: Archive, label: 'Archive', active: false },
                { icon: Sparkles, label: 'AI Assistant', active: false },
              ].map(({ icon: Icon, label, badge, active }) => (
                <div
                  key={label}
                  className={`flex items-center justify-between px-3 py-1.5 rounded-md text-xs mb-0.5 ${
                    active ? 'bg-neutral-100 font-semibold text-neutral-900' : 'text-neutral-500'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="size-3.5" />
                    {label}
                  </span>
                  {badge && (
                    <span className="bg-neutral-900 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                      {badge}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Email list mock */}
            <div className="flex-1 p-4 overflow-hidden">
              {[
                { from: 'Sarah Johnson', subject: 'Q3 Marketing Strategy Review', time: '2m ago', unread: true, color: '#7c3aed' },
                { from: 'Dev Team', subject: 'Sprint Retrospective Notes', time: '15m ago', unread: true, color: '#0ea5e9' },
                { from: 'Alex Chen', subject: 'Design System Updates', time: '1h ago', unread: false, color: '#f54900' },
                { from: 'HR Department', subject: 'Benefits Enrollment Reminder', time: '3h ago', unread: false, color: '#009689' },
                { from: 'Mike Wilson', subject: 'Client Feedback: Project Alpha', time: 'Yesterday', unread: false, color: '#fe9a00' },
              ].map((email, i) => (
                <div
                  key={i}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg mb-1 transition-colors ${
                    i === 0 ? 'bg-blue-50/60 border-l-2 border-l-blue-500' : 'hover:bg-neutral-50'
                  }`}
                >
                  <div
                    className="size-8 shrink-0 rounded-full text-white text-[10px] font-bold flex items-center justify-center"
                    style={{ background: email.color }}
                  >
                    {email.from.split(' ').map(w => w[0]).join('')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between items-center">
                      <span className={`text-xs truncate ${email.unread ? 'font-bold text-neutral-900' : 'font-medium text-neutral-600'}`}>
                        {email.from}
                      </span>
                      <span className="text-[10px] text-neutral-400 shrink-0 ml-2">{email.time}</span>
                    </div>
                    <p className={`text-[11px] truncate ${email.unread ? 'font-semibold text-neutral-800' : 'text-neutral-500'}`}>
                      {email.subject}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── FEATURES ─── */}
      <section className="max-w-6xl mx-auto px-6 pb-24">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Everything you need,{' '}
            <span className="bg-gradient-to-r from-violet-600 to-blue-500 bg-clip-text text-transparent">
              nothing you don&apos;t
            </span>
          </h2>
          <p className="text-neutral-500 mt-4 max-w-lg mx-auto">
            Three powerful tools unified into one seamless experience.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {/* Feature 1: Smart Inbox */}
          <div className="group relative rounded-2xl border border-neutral-200 bg-white p-8 hover:border-neutral-300 hover:shadow-xl transition-all duration-300 cursor-default">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-blue-50/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative">
              <div className="size-12 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 text-white flex items-center justify-center mb-5 shadow-lg shadow-blue-500/20 group-hover:scale-110 transition-transform">
                <Inbox className="size-6" />
              </div>
              <h3 className="font-bold text-lg mb-2">Smart Inbox</h3>
              <p className="text-neutral-500 text-sm leading-relaxed mb-6">
                View, search, compose, and organize your Gmail directly. Full folder support, priority sorting, 
                star, archive, and delete — all with keyboard shortcuts.
              </p>
              <ul className="space-y-2.5">
                {['Advanced multi-field search', 'Compose & send emails', 'Priority indicators', 'Keyboard shortcuts'].map(item => (
                  <li key={item} className="flex items-center gap-2 text-xs text-neutral-600">
                    <div className="size-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Check className="size-3" />
                    </div>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Feature 2: Calendar */}
          <div className="group relative rounded-2xl border border-neutral-200 bg-white p-8 hover:border-neutral-300 hover:shadow-xl transition-all duration-300 cursor-default">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-violet-50/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative">
              <div className="size-12 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center mb-5 shadow-lg shadow-violet-500/20 group-hover:scale-110 transition-transform">
                <CalendarDays className="size-6" />
              </div>
              <h3 className="font-bold text-lg mb-2">Calendar View</h3>
              <p className="text-neutral-500 text-sm leading-relaxed mb-6">
                See your Google Calendar events in a beautiful weekly or daily layout. 
                Create, edit, and manage meetings without leaving mailflow.
              </p>
              <ul className="space-y-2.5">
                {['Week & day views', 'Create new events', 'Edit & delete meetings', 'Color-coded events'].map(item => (
                  <li key={item} className="flex items-center gap-2 text-xs text-neutral-600">
                    <div className="size-5 rounded-full bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                      <Check className="size-3" />
                    </div>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Feature 3: AI Assistant */}
          <div className="group relative rounded-2xl border border-neutral-200 bg-white p-8 hover:border-neutral-300 hover:shadow-xl transition-all duration-300 cursor-default">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-amber-50/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative">
              <div className="size-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center mb-5 shadow-lg shadow-amber-500/20 group-hover:scale-110 transition-transform">
                <Sparkles className="size-6" />
              </div>
              <h3 className="font-bold text-lg mb-2">AI Assistant</h3>
              <p className="text-neutral-500 text-sm leading-relaxed mb-6">
                Chat with your AI assistant powered by Gemini. Draft emails, summarize threads, 
                schedule meetings, and manage tasks through natural conversation.
              </p>
              <ul className="space-y-2.5">
                {['Natural language commands', 'Email drafting & replies', 'Calendar scheduling', 'Smart summaries'].map(item => (
                  <li key={item} className="flex items-center gap-2 text-xs text-neutral-600">
                    <div className="size-5 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Check className="size-3" />
                    </div>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ─── HOW IT WORKS ─── */}
      <section className="bg-neutral-50 border-y border-neutral-200">
        <div className="max-w-6xl mx-auto px-6 py-24">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Get started in{' '}
              <span className="bg-gradient-to-r from-emerald-500 to-cyan-500 bg-clip-text text-transparent">
                three steps
              </span>
            </h2>
            <p className="text-neutral-500 mt-4 max-w-md mx-auto">
              From sign-up to fully organized inbox in under a minute.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              {
                step: '01',
                title: 'Create Your Account',
                description: 'Sign up with your email or directly with Google. It takes just seconds.',
                color: 'from-violet-500 to-blue-500',
              },
              {
                step: '02',
                title: 'Connect Gmail',
                description: 'Securely link your Google account. We only read and manage on your behalf.',
                color: 'from-blue-500 to-cyan-500',
              },
              {
                step: '03',
                title: 'Start Working',
                description: 'Your emails, calendar, and AI assistant are ready. Everything in one place.',
                color: 'from-cyan-500 to-emerald-500',
              },
            ].map(({ step, title, description, color }) => (
              <div key={step} className="text-center">
                <div className={`inline-flex items-center justify-center size-14 rounded-2xl bg-gradient-to-br ${color} text-white font-bold text-lg mb-5 shadow-lg`}>
                  {step}
                </div>
                <h3 className="font-bold text-base mb-2">{title}</h3>
                <p className="text-neutral-500 text-sm leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SECURITY ─── */}
      <section className="max-w-6xl mx-auto px-6 py-24">
        <div className="rounded-3xl bg-neutral-900 text-white p-10 sm:p-16 flex flex-col lg:flex-row items-center gap-10 lg:gap-16 relative overflow-hidden">
          {/* Decorative elements */}
          <div className="absolute top-0 right-0 w-80 h-80 rounded-full bg-gradient-to-br from-violet-500/20 to-transparent blur-3xl" />
          <div className="absolute bottom-0 left-0 w-60 h-60 rounded-full bg-gradient-to-tr from-blue-500/20 to-transparent blur-3xl" />

          <div className="relative flex-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-semibold mb-6">
              <Shield className="size-3.5" />
              Enterprise-Grade Security
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4">
              Your data stays yours.
            </h2>
            <p className="text-neutral-400 text-sm sm:text-base leading-relaxed max-w-lg mb-6">
              Multi-tenant architecture ensures complete isolation between accounts. 
              Encrypted sessions, secure OAuth, and zero data sharing — ever.
            </p>
            <ul className="space-y-3">
              {['Multi-tenant data isolation', 'Secure HttpOnly session cookies', 'OAuth 2.0 with Google', 'No third-party data sharing'].map(item => (
                <li key={item} className="flex items-center gap-2.5 text-sm text-neutral-300">
                  <div className="size-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <Check className="size-3" />
                  </div>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative shrink-0">
            <div className="size-48 sm:size-56 rounded-3xl bg-gradient-to-br from-white/10 to-white/5 border border-white/10 flex items-center justify-center backdrop-blur">
              <Shield className="size-20 sm:size-24 text-emerald-400/80" />
            </div>
          </div>
        </div>
      </section>

     {/* ─── PRICING ─── */}
      <section id="pricing" className="max-w-6xl mx-auto px-6 py-24 border-t border-neutral-200/60 relative">
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-violet-50 border border-violet-100 text-violet-700 text-xs font-semibold mb-4 shadow-sm">
            <Zap className="size-3.5" />
            Simple, Transparent Pricing
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Plans for{' '}
            <span className="bg-gradient-to-r from-violet-600 to-blue-500 bg-clip-text text-transparent">
              every workflow
            </span>
          </h2>
          <p className="text-neutral-500 mt-4 max-w-md mx-auto text-sm sm:text-base">
            Choose the perfect plan to boost your productivity. Cancel or change plans anytime.
          </p>
          {/* Monthly / Yearly Toggle */}
          <div className="flex items-center justify-center gap-3 mt-8">
            <span className={`text-sm font-medium ${!isYearly ? 'text-neutral-900' : 'text-neutral-400'}`}>Monthly</span>
            <button
              onClick={() => setIsYearly(!isYearly)}
              className="w-12 h-6 bg-neutral-900 rounded-full p-0.5 relative transition-colors cursor-pointer"
              aria-label="Toggle billing interval"
            >
              <div
                className={`size-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${
                  isYearly ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
            <span className={`text-sm font-medium flex items-center gap-1.5 ${isYearly ? 'text-neutral-900' : 'text-neutral-400'}`}>
              Yearly
              <span className="bg-emerald-100 text-emerald-800 text-[10px] px-2 py-0.5 rounded-full font-semibold">
                Save 20%
              </span>
            </span>
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto items-stretch">
          {/* Plan 1: Free */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 flex flex-col justify-between hover:border-neutral-300 hover:shadow-lg transition-all duration-300">
            <div>
              <h3 className="font-bold text-lg text-neutral-900 mb-2">Free Starter</h3>
              <p className="text-neutral-400 text-xs mb-6">Perfect for testing the waters</p>
              <div className="flex items-baseline mb-6">
                <span className="text-4xl font-bold tracking-tight text-neutral-900">$0</span>
                <span className="text-neutral-500 text-xs ml-1">/ month</span>
              </div>
              <ul className="space-y-4 mb-8">
                {[
                  '1 Connected Google Account',
                  'Core Inbox & Calendar View',
                  'Fast rule-based priority triaging',
                  '50 AI Assistant queries / month',
                  'Standard search functionality',
                ].map(feat => (
                  <li key={feat} className="flex items-start gap-2.5 text-xs text-neutral-600">
                    <Check className="size-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link href="/login" className="w-full">
              <Button variant="outline" className="w-full border-neutral-200 text-neutral-800 hover:bg-neutral-50 rounded-xl cursor-pointer">
                Get Started
              </Button>
            </Link>
          </div>
          {/* Plan 2: Pro (Featured) */}
          <div className="rounded-2xl border-2 border-violet-600 bg-white p-8 flex flex-col justify-between relative hover:shadow-xl transition-all duration-300 shadow-lg shadow-violet-100/50">
            <div className="absolute top-0 right-1/2 translate-x-1/2 -translate-y-1/2 bg-violet-600 text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider">
              Most Popular
            </div>
            <div>
              <h3 className="font-bold text-lg text-neutral-900 mb-2">Pro User</h3>
              <p className="text-neutral-400 text-xs mb-6">For power users who want AI superpowers</p>
              <div className="flex items-baseline mb-6">
                <span className="text-4xl font-bold tracking-tight text-neutral-900">
                  ${isYearly ? '7.20' : '9'}
                </span>
                <span className="text-neutral-500 text-xs ml-1">
                  / month {isYearly && <span className="text-emerald-600 font-semibold">(billed yearly)</span>}
                </span>
              </div>
              <ul className="space-y-4 mb-8">
                {[
                  'Unlimited Connected Accounts',
                  'Real-time Google API Sync',
                  'Gemini AI Priority Triaging',
                  'Unlimited AI Assistant queries',
                  'Advanced multi-field search',
                  'Priority support response',
                ].map(feat => (
                  <li key={feat} className="flex items-start gap-2.5 text-xs text-neutral-600">
                    <Check className="size-4 text-violet-600 shrink-0 mt-0.5" />
                    <span className="font-medium text-neutral-800">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link href="/login" className="w-full">
              <Button className="w-full bg-violet-600 hover:bg-violet-700 text-white rounded-xl cursor-pointer shadow-md shadow-violet-600/10">
                Upgrade to Pro
              </Button>
            </Link>
          </div>
          {/* Plan 3: Enterprise */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 flex flex-col justify-between hover:border-neutral-300 hover:shadow-lg transition-all duration-300">
            <div>
              <h3 className="font-bold text-lg text-neutral-900 mb-2">Enterprise</h3>
              <p className="text-neutral-400 text-xs mb-6">For organizations requiring scale & security</p>
              <div className="flex items-baseline mb-6">
                <span className="text-4xl font-bold tracking-tight text-neutral-900">
                  ${isYearly ? '23' : '29'}
                </span>
                <span className="text-neutral-500 text-xs ml-1">
                  / month {isYearly && <span className="text-emerald-600 font-semibold">(billed yearly)</span>}
                </span>
              </div>
              <ul className="space-y-4 mb-8">
                {[
                  'Everything in Pro tier',
                  'Dedicated database sync pools',
                  'Custom AI model fine-tuning',
                  'Custom integrations & custom webhooks',
                  'SLA agreements & 24/7 support',
                  'SAML Single Sign-On (SSO)',
                ].map(feat => (
                  <li key={feat} className="flex items-start gap-2.5 text-xs text-neutral-600">
                    <Check className="size-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link href="/login" className="w-full">
              <Button variant="outline" className="w-full border-neutral-200 text-neutral-800 hover:bg-neutral-50 rounded-xl cursor-pointer">
                Contact Sales
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ─── CTA ─── */}
      <section className="max-w-6xl mx-auto px-6 pb-24">
        <div className="text-center py-16">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4">
            Ready to simplify your email?
          </h2>
          <p className="text-neutral-500 max-w-md mx-auto mb-8">
            Join mailflow today and experience the future of email management.
          </p>
          <div className="flex justify-center gap-4">
            {isLoggedIn ? (
              <Link href="/inbox">
                <Button className="bg-neutral-900 text-white hover:bg-neutral-800 h-13 px-8 text-base rounded-2xl cursor-pointer shadow-lg hover:shadow-xl transition-all gap-2 font-semibold">
                  Go to Your Inbox
                  <ArrowRight className="size-5" />
                </Button>
              </Link>
            ) : (
              <Link href="/login">
                <Button className="bg-neutral-900 text-white hover:bg-neutral-800 h-13 px-8 text-base rounded-2xl cursor-pointer shadow-lg hover:shadow-xl transition-all gap-2 font-semibold">
                  Get Started — It&apos;s Free
                  <ArrowRight className="size-5" />
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* ─── FOOTER ─── */}
      <footer className="border-t border-neutral-200 dark:border-white/[0.06] bg-neutral-50 dark:bg-[#0a0a0b]">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="size-7 rounded-lg bg-neutral-900 text-white flex justify-center items-center">
              <Mail className="size-4" />
            </div>
            <span className="font-bold text-sm tracking-tight">mailflow</span>
          </div>
          <p className="text-xs text-neutral-400">
            © {new Date().getFullYear()} Mailflow. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}