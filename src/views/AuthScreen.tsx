import { useState, type FormEvent } from 'react';
import { Mail, Lock, User as UserIcon, Eye, EyeOff, ArrowRight, Sparkles, ShieldCheck, BarChart3, Zap } from 'lucide-react';
import { LogoMark, LogoWordmark } from '@/components/Logo';
import { useAuth } from '@/hooks/useAuth';

type Mode = 'login' | 'signup';

export function AuthScreen() {
  const { login, signup, loginDemo } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const result =
      mode === 'login'
        ? await login(email, password)
        : await signup(name, email, password);
    if (!result.ok) setError(result.error || 'Something went wrong. Please try again.');
    setBusy(false);
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a0f1a] via-[#0c121f] to-cyan-950/30 lg:flex">
      {/* Left brand panel */}
      <div className="relative hidden overflow-hidden border-r border-slate-800/60 lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute inset-0 grid-bg opacity-30" />
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-cyan-600/20 blur-3xl" />
        <div className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-blue-700/20 blur-3xl" />

        <div className="relative z-10">
          <LogoMark size={56} />
          <div className="mt-4"><LogoWordmark size="lg" /></div>
        </div>

        <div className="relative z-10 max-w-md">
          <h2 className="text-3xl font-bold leading-tight text-white">
            Smart HVAC Data Quality,<br />Energy Prediction &amp; Visualization
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            AI-powered predictive control for building HVAC energy performance.
            Detect anomalies, forecast consumption, and optimize efficiency — all in one
            professional engineering dashboard.
          </p>

          <div className="mt-8 space-y-3">
            <FeatureRow icon={<BarChart3 size={18} />} title="Real-time Analytics" desc="Live monitoring across rooms and HVAC units" />
            <FeatureRow icon={<Zap size={18} />} title="Predictive Forecasting" desc="ML-based energy prediction with confidence bounds" />
            <FeatureRow icon={<ShieldCheck size={18} />} title="Data Quality Engine" desc="Automated cleaning, imputation, and validation" />
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-600">© 2026 IntelliHVAC. Professional HVAC analytics platform.</p>
      </div>

      {/* Right auth panel */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="mb-8 flex flex-col items-center lg:hidden">
            <LogoMark size={56} />
            <div className="mt-3"><LogoWordmark size="md" /></div>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-7 backdrop-blur-sm">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-white">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                {mode === 'login' ? 'Sign in to access your HVAC dashboard' : 'Start monitoring your HVAC system in minutes'}
              </p>
            </div>

            {/* Mode toggle */}
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1">
              <button
                onClick={() => switchMode('login')}
                className={`rounded-lg py-2 text-sm font-medium transition-all ${
                  mode === 'login' ? 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/20' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                onClick={() => switchMode('signup')}
                className={`rounded-lg py-2 text-sm font-medium transition-all ${
                  mode === 'signup' ? 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/20' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={submit} className="space-y-4">
              {mode === 'signup' && (
                <Field
                  icon={<UserIcon size={17} />}
                  label="Full Name"
                  type="text"
                  value={name}
                  onChange={setName}
                  placeholder="Building Manager"
                  required
                />
              )}
              <Field
                icon={<Mail size={17} />}
                label="Email Address"
                type="email"
                value={email}
                onChange={setEmail}
                placeholder="manager@building.com"
                required
              />
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">Password</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"><Lock size={17} /></span>
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                    required
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/60 py-2.5 pl-10 pr-10 text-sm text-slate-200 outline-none transition-colors placeholder:text-slate-600 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  >
                    {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-400">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-sm font-semibold text-white transition-all hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60"
              >
                {busy ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Please wait...
                  </span>
                ) : (
                  <>
                    {mode === 'login' ? 'Sign In' : 'Create Account'}
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-800" />
              <span className="text-xs text-slate-500">or</span>
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            <button
              onClick={loginDemo}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/5 py-2.5 text-sm font-semibold text-cyan-400 transition-all hover:bg-cyan-500/10"
            >
              <Sparkles size={16} />
              Continue with Demo Account
            </button>
            <p className="mt-2 text-center text-xs text-slate-500">
              Explore all features instantly — no sign-up required
            </p>
          </div>

          <p className="mt-6 text-center text-xs text-slate-600">
            By continuing you agree to IntelliHVAC's terms of service and privacy policy.
          </p>
        </div>
      </div>
    </div>
  );
}

function Field({ icon, label, type, value, onChange, placeholder, required }: {
  icon: React.ReactNode; label: string; type: string; value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-slate-400">{label}</label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">{icon}</span>
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          className="w-full rounded-xl border border-slate-700 bg-slate-900/60 py-2.5 pl-10 pr-3 text-sm text-slate-200 outline-none transition-colors placeholder:text-slate-600 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30"
        />
      </div>
    </div>
  );
}

function FeatureRow({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/20">
        {icon}
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-200">{title}</p>
        <p className="text-xs text-slate-500">{desc}</p>
      </div>
    </div>
  );
}
