import React, { useEffect, useState } from 'react';
import { Loader2, Mail, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../services/api.ts';

export const AuthModal: React.FC = () => {
  const { authModalOpen, closeAuthModal, consumeAuthCallback, setUserSession, addToast, t } = useApp();

  const [tab, setTab] = useState<'email' | 'google' | 'otp'>('email');
  const [emailMode, setEmailMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [authConfig, setAuthConfig] = useState<{
    googleOAuthConfigured: boolean;
    demoOtpMode: boolean;
  }>({ googleOAuthConfigured: false, demoOtpMode: true });

  // Email fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetCode, setResetCode] = useState('');

  // Google Demo fields
  const [gName, setGName] = useState('');
  const [gEmail, setGEmail] = useState('');

  // OTP fields
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (!authModalOpen) return;
    setError('');
    setInfo('');
    apiRequest<{ googleOAuthConfigured: boolean; demoOtpMode: boolean }>('/api/auth/config')
      .then(setAuthConfig)
      .catch(() => {});
  }, [authModalOpen]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  if (!authModalOpen) return null;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (emailMode === 'login') {
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setUserSession(res.user, res.token);
        addToast(`Welcome back, ${res.user.name}`, 'success');
        consumeAuthCallback();
      } else if (emailMode === 'register') {
        const res = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, password, confirmPassword }),
        });
        setUserSession(res.user, res.token);
        addToast('Account created successfully.', 'success');
        consumeAuthCallback();
      } else if (emailMode === 'forgot') {
        const res = await apiRequest('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setInfo(res.demoResetCode ? `${res.message} Code: ${res.demoResetCode}` : res.message);
        if (res.demoResetCode) setResetCode(res.demoResetCode);
        setEmailMode('reset');
      } else if (emailMode === 'reset') {
        const res = await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email, resetCode, newPassword: password }),
        });
        setInfo(res.message);
        setEmailMode('login');
        setPassword('');
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ demoMode: true, name: gName, email: gEmail }),
      });
      setUserSession(res.user, res.token);
      addToast('Signed in with Google (Demo mode).', 'success');
      consumeAuthCallback();
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone: otpPhone }),
      });
      setOtpSent(true);
      setResendIn(res.resendAfterSeconds || 25);
      if (res.demoOtp) {
        setDemoOtpHint(res.demoOtp);
        setInfo(res.message);
      } else {
        setInfo(res.message);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone: otpPhone, otp: otpCode }),
      });
      setUserSession(res.user, res.token);
      addToast('Signed in with Mobile OTP.', 'success');
      consumeAuthCallback();
    } catch (err: any) {
      setError(err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'w-full px-3.5 py-2.5 rounded-xl aurora-input text-sm';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040711]/75  p-4">
      <div className="w-full max-w-md rounded-2xl aurora-card overflow-hidden animate-fade-in relative shadow-2xl">
        {/* Subtle aurora top accent line */}
        <div
          className="h-1 w-full"
          style={{ background: 'linear-gradient(90deg, #5227FF 0%, #7A56FF 50%, #B497CF 100%)' }}
        />

        <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-[#E4DCF0] dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('auth.title')}</h2>
            <p className="text-xs text-[#625878] dark:text-[#94A3B8] mt-0.5">{t('auth.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label={t('common.close')}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#625878] dark:text-[#94A3B8] hover:bg-[#F1EBFA] dark:hover:bg-[#334155] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Method Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl aurora-elevated">
            <button
              type="button"
              onClick={() => { setTab('email'); setError(''); setInfo(''); }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === 'email'
                  ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#5227FF] dark:text-[#38BDF8] shadow-sm border border-transparent dark:border-[#38BDF8]/30'
                  : 'text-[#625878] dark:text-[#94A3B8] hover:text-[#1E1730] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span className="truncate">Email</span>
            </button>
            <button
              type="button"
              onClick={() => { setTab('google'); setError(''); setInfo(''); }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === 'google'
                  ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#5227FF] dark:text-[#38BDF8] shadow-sm border border-transparent dark:border-[#38BDF8]/30'
                  : 'text-[#625878] dark:text-[#94A3B8] hover:text-[#1E1730] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>Google</span>
            </button>
            <button
              type="button"
              onClick={() => { setTab('otp'); setError(''); setInfo(''); }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === 'otp'
                  ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#5227FF] dark:text-[#38BDF8] shadow-sm border border-transparent dark:border-[#38BDF8]/30'
                  : 'text-[#625878] dark:text-[#94A3B8] hover:text-[#1E1730] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>OTP</span>
            </button>
          </div>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#F1EBFA] dark:bg-sky-900/30 border border-[#E4DCF0] dark:border-[#38BDF8]/35 text-[#5227FF] dark:text-[#38BDF8] text-xs font-medium">
              {info}
            </div>
          )}

          {/* TAB 1: EMAIL & PASSWORD */}
          {tab === 'email' && (
            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {emailMode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">{t('auth.fullName')}</label>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="e.g. Lahari Kambala" />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">{t('checkout.email')}</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="you@example.com" />
              </div>

              {emailMode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">{t('checkout.phone')}</label>
                  <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} placeholder="10-digit mobile number" />
                </div>
              )}

              {emailMode === 'reset' && (
                <div>
                  <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">Reset Code</label>
                  <input type="text" required value={resetCode} onChange={(e) => setResetCode(e.target.value)} className={`${inputClass} font-mono`} placeholder="6-character code" />
                </div>
              )}

              {(emailMode === 'login' || emailMode === 'register' || emailMode === 'reset') && (
                <div>
                  <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">{t('auth.password')}</label>
                  <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} placeholder="Minimum 6 characters" />
                </div>
              )}

              {emailMode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">{t('auth.confirmPassword')}</label>
                  <input type="password" required minLength={6} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} placeholder="Re-enter password" />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl aurora-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {emailMode === 'login' && t('auth.login')}
                  {emailMode === 'register' && t('auth.register')}
                  {emailMode === 'forgot' && 'Send Reset Code'}
                  {emailMode === 'reset' && t('auth.reset')}
                </span>
              </button>

              <div className="flex items-center justify-between pt-2 text-xs text-[#625878] dark:text-[#94A3B8]">
                {emailMode === 'login' ? (
                  <>
                    <button type="button" onClick={() => { setEmailMode('forgot'); setError(''); }} className="hover:text-[#5227FF] dark:hover:text-[#C49A45] cursor-pointer">
                      {t('auth.forgot')}
                    </button>
                    <button type="button" onClick={() => { setEmailMode('register'); setError(''); }} className="font-semibold text-[#5227FF] dark:text-[#38BDF8] hover:underline cursor-pointer">
                      {t('auth.register')}
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => { setEmailMode('login'); setError(''); }} className="font-semibold text-[#5227FF] dark:text-[#38BDF8] hover:underline cursor-pointer">
                    Back to {t('auth.login')}
                  </button>
                )}
              </div>
            </form>
          )}

          {/* TAB 2: GOOGLE SIGN-IN */}
          {tab === 'google' && (
            <form onSubmit={handleGoogleDemo} className="space-y-3.5">
              {!authConfig.googleOAuthConfigured && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs leading-relaxed">
                  {t('auth.demoGoogleNotice')} Enter your name and email below to test unified Google account creation in the database.
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">{t('auth.fullName')}</label>
                <input type="text" required value={gName} onChange={(e) => setGName(e.target.value)} className={inputClass} placeholder="Full Name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">Google Email</label>
                <input type="email" required value={gEmail} onChange={(e) => setGEmail(e.target.value)} className={inputClass} placeholder="name@gmail.com" />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl aurora-btn-secondary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t('auth.continueGoogle')}</span>
              </button>
            </form>
          )}

          {/* TAB 3: MOBILE OTP */}
          {tab === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-3.5">
              {authConfig.demoOtpMode && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs leading-relaxed">
                  {t('auth.demoOtpNotice')}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">{t('checkout.phone')}</label>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    required
                    value={otpPhone}
                    onChange={(e) => setOtpPhone(e.target.value)}
                    className={inputClass}
                    placeholder="9876543210"
                  />
                  <button
                    type="button"
                    disabled={loading || resendIn > 0 || otpPhone.replace(/\D/g, '').length < 10}
                    onClick={handleSendOtp}
                    className="px-3.5 py-2.5 rounded-xl aurora-btn-secondary text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    {resendIn > 0 ? `${resendIn}s` : otpSent ? t('auth.resendOtp') : t('auth.sendOtp')}
                  </button>
                </div>
              </div>

              {otpSent && (
                <>
                  {demoOtpHint && (
                    <div className="px-3.5 py-2.5 rounded-xl aurora-elevated text-xs flex items-center justify-between">
                      <span className="text-[#625878] dark:text-[#94A3B8]">Demo OTP (no SMS sent):</span>
                      <span className="font-mono font-bold text-base tracking-widest text-[#5227FF] dark:text-[#38BDF8] tabular-nums">{demoOtpHint}</span>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-[#1E1730] dark:text-[#94A3B8] mb-1">{t('auth.otpLabel')}</label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      className={`${inputClass} font-mono tracking-widest text-center text-base`}
                      placeholder="••••••"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="w-full py-2.5 px-4 rounded-xl aurora-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{t('auth.verifyOtp')}</span>
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
