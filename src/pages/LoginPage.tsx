import React, { useState } from 'react';
import { Network, Terminal, ShieldAlert, Flag, ArrowRight, ArrowLeft, CheckCircle2, Lock, Mail, User as UserIcon, Languages, Eye, EyeOff } from 'lucide-react';
import { User } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { api, apiUrl } from '../services/api';
import { supabase } from '../services/supabase';
import './LoginPage.css';

// Decorative topology: one healthy uplink, one faulty access link to locate.
const LoginTopology: React.FC = () => (
  <svg viewBox="0 0 360 150" aria-hidden="true" focusable="false">
    <line className="lt-link lt-link-up" x1="180" y1="30" x2="90" y2="78" />
    <line className="lt-link" x1="180" y1="30" x2="270" y2="78" />
    <line className="lt-link" x1="90" y1="78" x2="40" y2="124" />
    <line className="lt-link" x1="90" y1="78" x2="140" y2="124" />
    <line className="lt-link-down" x1="270" y1="78" x2="225" y2="124" />
    <line className="lt-link" x1="270" y1="78" x2="320" y2="124" />
    <rect className="lt-node lt-node-core" x="156" y="16" width="48" height="28" rx="6" />
    <text className="lt-label" x="180" y="33" textAnchor="middle">R1</text>
    {[{ x: 90, l: 'SW1' }, { x: 270, l: 'SW2' }].map(({ x, l }) => (
      <g key={l}><rect className="lt-node" x={x - 24} y="66" width="48" height="24" rx="5" /><text className="lt-label" x={x} y="81" textAnchor="middle">{l}</text></g>
    ))}
    {[{ x: 40, l: 'PC1' }, { x: 140, l: 'PC2' }, { x: 225, l: 'PC3' }, { x: 320, l: 'SRV' }].map(({ x, l }) => (
      <g key={l}><rect className="lt-node" x={x - 20} y="114" width="40" height="22" rx="5" /><text className="lt-label" x={x} y="128" textAnchor="middle">{l}</text></g>
    ))}
  </svg>
);

interface LoginPageProps {
  onLoginSuccess: (user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { language, toggleLanguage, t } = useLanguage();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('student@capstone.edu');
  const [username, setUsername] = useState('cadet_networker');
  const [password, setPassword] = useState('demo123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const tr = (th: string, en: string) => (language === 'th' ? th : en);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const body = isRegister 
        ? { username, email, password }
        : { email, password };

      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(language === 'th' ? 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูลอีกครั้ง' : (data.error || 'Authentication failed'));
      }

      onLoginSuccess(data.user);
    } catch (err: any) {
      setError(language === 'th' ? 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูลอีกครั้ง' : (err.message || 'An error occurred during authentication'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.requestPasswordReset(email);
      setResetSent(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (/not available/i.test(message)) {
        setError(tr('ระบบนี้ยังส่งอีเมลตั้งรหัสผ่านใหม่ไม่ได้ กรุณาติดต่อผู้ดูแลระบบเพื่อขอลิงก์ตั้งรหัสผ่านใหม่', 'Reset emails are not available here. Please ask an administrator for a reset link.'));
      } else if (/too many/i.test(message)) {
        setError(tr('ขอลิงก์บ่อยเกินไป กรุณารอประมาณ 15 นาทีแล้วลองใหม่', 'Too many requests. Please wait about 15 minutes and try again.'));
      } else {
        setError(tr('ส่งลิงก์ไม่สำเร็จ กรุณาลองใหม่ภายหลัง หรือติดต่อผู้ดูแลระบบ', 'Could not send the reset link. Please try again later or contact an administrator.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const openForgot = (open: boolean) => {
    setForgotMode(open);
    setResetSent(false);
    setError(null);
  };

  const handleGoogleLogin = async () => {
    if (!supabase) {
      setError(language === 'th'
        ? 'ยังไม่ได้ตั้งค่า Supabase สำหรับ Google Login'
        : 'Supabase is not configured for Google sign-in.');
      return;
    }

    setError(null);
    setLoading(true);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) {
      setError(oauthError.message);
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-frame">
        <section className="login-intro" aria-labelledby="login-heading">
          <div className="login-topbar">
            <div className="login-brand">
              <span className="login-brand-mark"><Network className="w-5 h-5" aria-hidden="true" /></span>
              <div className="min-w-0">
                <div className="login-brand-name">{t('login.title')}</div>
                <div className="login-brand-sub">{t('login.subtitle')}</div>
              </div>
            </div>
            <button
              id="login-lang-switch"
              type="button"
              onClick={toggleLanguage}
              className="login-lang"
              aria-label={tr('ไทย / EN – เปลี่ยนภาษาเป็นภาษาอังกฤษ', 'ไทย / EN – Switch language to Thai')}
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span data-active={language === 'th'}>ไทย</span>
              <span className="login-lang-sep" aria-hidden="true">/</span>
              <span data-active={language === 'en'}>EN</span>
            </button>
          </div>

          <div className="login-headline">
            <h1 id="login-heading">{t('login.hero_heading')}</h1>
            <p>{t('login.hero_desc')}</p>
          </div>

          <figure className="login-topology">
            <LoginTopology />
            <figcaption><i aria-hidden="true" />{tr('ค้นหาลิงก์ที่ผิดปกติ วิเคราะห์สาเหตุ แล้วส่ง FLAG', 'Find the faulty link, trace the root cause, capture the flag')}</figcaption>
          </figure>

          <ul className="login-features">
            <li><Terminal className="w-4 h-4" aria-hidden="true" /><div><strong>{t('login.feat_labs_title')}</strong><span>{t('login.feat_labs_desc')}</span></div></li>
            <li><ShieldAlert className="w-4 h-4" aria-hidden="true" /><div><strong>{t('login.feat_troubleshoot_title')}</strong><span>{t('login.feat_troubleshoot_desc')}</span></div></li>
            <li><Flag className="w-4 h-4" aria-hidden="true" /><div><strong>{t('login.feat_ctf_title')}</strong><span>{t('login.feat_ctf_desc')}</span></div></li>
          </ul>

          <p className="login-research">{t('login.research_tag')}</p>
        </section>

        <main className="login-panel">
          <div className="login-panel-inner">
            {forgotMode ? (
              <>
                <div>
                  <h2>{tr('ลืมรหัสผ่าน', 'Reset your password')}</h2>
                  <p className="login-panel-lede">{tr('กรอกชื่อผู้ใช้หรืออีเมล เราจะส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลของบัญชี', 'Enter your username or email and we will email you a link to set a new password.')}</p>
                </div>

                {resetSent ? (
                  <div className="login-notice" role="status">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <p>{tr('ถ้ามีบัญชีนี้ในระบบ เราได้ส่งลิงก์ไปที่อีเมลแล้ว ลิงก์ใช้ได้ครั้งเดียว กรุณาตรวจกล่องจดหมายและโฟลเดอร์สแปม', 'If an account exists, we have emailed it a reset link. The link works once; check your inbox and spam folder.')}</p>
                  </div>
                ) : (
                  <form onSubmit={handleForgotSubmit} className="login-form">
                    <div className="login-field">
                      <label htmlFor="login-reset-email">{tr('ชื่อผู้ใช้หรืออีเมล', 'Username or email')}</label>
                      <div className="login-input">
                        <Mail className="w-4 h-4" aria-hidden="true" />
                        <input
                          id="login-reset-email"
                          type="text"
                          required
                          autoFocus
                          autoComplete="username"
                          autoCapitalize="none"
                          spellCheck={false}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="student@university.edu"
                        />
                      </div>
                    </div>

                    {error && <div className="login-error" role="alert">{error}</div>}

                    <button id="reset-request-btn" type="submit" disabled={loading} className="login-btn login-btn-primary">
                      <span>{loading ? tr('กำลังส่ง...', 'Sending...') : tr('ส่งลิงก์ตั้งรหัสผ่านใหม่', 'Send reset link')}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </form>
                )}

                <button type="button" onClick={() => openForgot(false)} className="login-btn login-btn-secondary">
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>{tr('กลับไปหน้าเข้าสู่ระบบ', 'Back to sign in')}</span>
                </button>
              </>
            ) : (
            <>
            <div>
              <h2>{isRegister ? tr('สร้างบัญชีผู้เรียน', 'Create your account') : tr('ยินดีต้อนรับกลับมา', 'Welcome back')}</h2>
              <p className="login-panel-lede">{isRegister ? tr('สมัครเพื่อเริ่มภารกิจแรกและเก็บ XP', 'Sign up to start your first mission and earn XP.') : tr('เข้าสู่ระบบเพื่อทำภารกิจต่อจากที่ค้างไว้', 'Sign in to continue where you left off.')}</p>
            </div>

            <div className="login-switch" role="group" aria-label={tr('เลือกการเข้าสู่ระบบหรือสมัครสมาชิก', 'Choose sign in or register')}>
              <button type="button" aria-pressed={!isRegister} onClick={() => setIsRegister(false)}>{t('login.tab_login')}</button>
              <button type="button" aria-pressed={isRegister} onClick={() => setIsRegister(true)}>{t('login.tab_register')}</button>
            </div>

            <form onSubmit={handleSubmit} className="login-form">
              {isRegister && (
                <div className="login-field">
                  <label htmlFor="login-username">{t('login.username')}</label>
                  <div className="login-input">
                    <UserIcon className="w-4 h-4" aria-hidden="true" />
                    <input
                      id="login-username"
                      type="text"
                      required
                      minLength={3}
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. net_cadet24"
                    />
                  </div>
                </div>
              )}

              <div className="login-field">
                <label htmlFor="login-email">{isRegister ? t('login.email') : tr('ชื่อผู้ใช้หรืออีเมล', 'Username or email')}</label>
                <div className="login-input">
                  {isRegister ? <Mail className="w-4 h-4" aria-hidden="true" /> : <UserIcon className="w-4 h-4" aria-hidden="true" />}
                  <input
                    id="login-email"
                    type={isRegister ? 'email' : 'text'}
                    required
                    autoComplete={isRegister ? 'email' : 'username'}
                    inputMode={isRegister ? 'email' : 'text'}
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={isRegister ? 'student@university.edu' : tr('ชื่อผู้ใช้ หรือ student@university.edu', 'username or student@university.edu')}
                  />
                </div>
              </div>

              <div className="login-field">
                <div className="login-field-head">
                  <label htmlFor="login-password">{t('login.password')}</label>
                  {!isRegister && (
                    <button
                      type="button"
                      onClick={() => openForgot(true)}
                      className="login-link"
                    >
                      {t('login.forgot_pwd')}
                    </button>
                  )}
                </div>
                <div className="login-input login-input-has-action">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isRegister ? 8 : undefined}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    className="login-reveal"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? tr('ซ่อนรหัสผ่าน', 'Hide password') : tr('แสดงรหัสผ่าน', 'Show password')}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {error && <div className="login-error" role="alert">{error}</div>}

              <button id="auth-submit-btn" type="submit" disabled={loading} className="login-btn login-btn-primary">
                <span>{loading ? (language === 'th' ? 'กำลังยืนยันข้อมูล...' : 'Authenticating...') : isRegister ? t('login.btn_register') : t('login.btn_login')}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            <div className="login-divider">{tr('หรือ', 'OR')}</div>

            <button id="google-login-btn" type="button" onClick={handleGoogleLogin} disabled={loading} className="login-btn login-btn-secondary">
              <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z" />
                <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.3-.4-3.5z" />
              </svg>
              <span>{language === 'th' ? 'เข้าสู่ระบบด้วย Google' : 'Continue with Google'}</span>
            </button>

            </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
