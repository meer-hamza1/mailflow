'use client';

import { useState, FormEvent } from "react";
import { LogIn, Mail, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from 'next/link';

export default function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Email and password are required');
      return;
    }
    if (isRegister && password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setError('');
    setLoading(true);

    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
    const payload = isRegister ? { email, password, name } : { email, password };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      // Successful login or registration: redirect to dashboard
      window.location.href = '/inbox';
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="bg-white text-neutral-950 w-full h-fit min-h-screen w-screen min-w-screen max-w-screen overflow-visible">
        <div className="min-h-[956px] bg-white text-neutral-950 flex flex-col">
          {/* Header */}
          <div className="border-neutral-200 border-t-0 border-r-0 border-b-1 border-l-0 border-solid flex px-8 py-4 justify-between items-center border-b">
            <Link href="/">
              <div className="flex items-center gap-3 cursor-pointer">
                <div className="size-10 shadow-sm rounded-full bg-neutral-100 text-neutral-950 flex justify-center items-center">
                  <Mail className="size-5" />
                </div>
                <div className="font-semibold text-lg leading-7 tracking-tight">
                  mailflow
                </div>
              </div>
            </Link>
            <a href="/api/auth/google/connect">
              <Button
                className="font-medium text-neutral-950 text-sm leading-5 px-3 gap-2 cursor-pointer"
                variant="ghost"
              >
                <LogIn className="size-4" />
                Connect Gmail
              </Button>
            </a>
          </div>

          {/* Form Content */}
          <div className="flex px-8 py-12 justify-center items-center flex-1">
            <div className="max-w-md shadow-[0_20px_60px_rgba(0,0,0,0.08)] rounded-3xl bg-white border-neutral-200 border border-solid p-8 w-full">
              <div className="text-center flex flex-col items-center gap-4 mb-6">
                <div className="size-14 shadow-sm rounded-2xl bg-neutral-100 text-neutral-950 flex justify-center items-center">
                  <Mail className="size-6" />
                </div>
                <div className="space-y-1">
                  <h1 className="font-semibold text-3xl leading-9 tracking-tight">
                    {isRegister ? 'Create your account' : 'Welcome back'}
                  </h1>
                  <p className="max-w-md text-neutral-500 text-xs leading-5 mx-auto">
                    {isRegister 
                      ? 'Sign up to organize conversations and keep your email workflow simple.'
                      : 'Login to access your Gmail conversations, calendar, and AI assistant.'
                    }
                  </p>
                </div>
              </div>

              {error && (
                <div className="bg-red-50 text-red-600 border border-red-100 rounded-xl p-3.5 text-xs text-center mb-4">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {isRegister && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-neutral-700">Full Name</label>
                    <Input
                      type="text"
                      placeholder="John Doe"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="rounded-xl h-10 border-neutral-200 text-sm"
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">Email Address</label>
                  <Input
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    className="rounded-xl h-10 border-neutral-200 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">Password</label>
                  <Input
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    className="rounded-xl h-10 border-neutral-200 text-sm"
                  />
                </div>

                <Button 
                  type="submit" 
                  disabled={loading}
                  className="w-full font-medium rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-50 text-sm leading-5 px-6 h-11 cursor-pointer transition-colors"
                >
                  {loading ? 'Processing...' : isRegister ? 'Register' : 'Login'}
                </Button>
              </form>

              {/* Divider */}
              <div className="relative my-6 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-neutral-100"></div>
                </div>
                <span className="relative bg-white px-3 text-xs text-neutral-400 font-medium">Or continue with</span>
              </div>

              {/* Google Button */}
              <a href="/api/auth/google/connect">
                <Button variant="outline" className="w-full font-medium rounded-xl border-neutral-200 text-neutral-700 hover:bg-neutral-50 text-sm leading-5 px-6 h-11 cursor-pointer transition-colors flex justify-center items-center gap-2">
                  <Sparkles className="size-4 text-purple-600" />
                  Sign in with Google
                </Button>
              </a>

              {/* Toggle Register/Login */}
              <p className="text-center text-xs text-neutral-500 mt-6">
                {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsRegister(!isRegister);
                    setError('');
                  }}
                  className="font-semibold text-neutral-950 hover:underline cursor-pointer bg-transparent border-none p-0"
                >
                  {isRegister ? 'Login' : 'Create an account'}
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
