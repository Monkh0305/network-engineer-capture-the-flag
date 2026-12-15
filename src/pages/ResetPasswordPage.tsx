import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Languages, Lock, Network } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { supabase } from '../services/supabase';
import './LoginPage.css';

type RecoveryLink = { accessToken: string; failed: boolean; errorCode: string };

// Reads a Supabase recovery link (#access_token=...&type=recovery or #error_code=...). Kept pure for React StrictMode.
function readRecoveryFromHash(): RecoveryLink {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const accessToken = hash.get('type') === 'recovery' ? hash.get('access_token') || '' : '';
  const failed = hash.has('error') || hash.has('error_code');
  const errorCode = (hash.get('error_code') || hash.get('error') || '').replace(/[^a-z0-9_]/gi, '').slice(0, 40);
  return { accessToken, failed, errorCode };
}

// Captured when this module loads, before the Supabase browser client (detectSessionInUrl) removes the hash.
// App.tsx can show a loading screen first, so reading the hash on mount may be too late.
let recoveryAtLoad: RecoveryLink = window.location.pathname === '/reset-password'
  ? readRecoveryFromHash()
  : { accessToken: '', failed: false, errorCode: '' };

function takeRecoveryLink(): RecoveryLink {
  const current = readRecoveryFromHash();
  if (current.accessToken || current.failed) return current;
  return recoveryAtLoad;
}

// True when a Supabase access token came from a recovery link. The server verifies this again.
function isRecoveryAccessToken(accessToken: string): boolean {
  try {
    const part = accessToken.split('.')[1] || '';
    const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return Array.isArray(payload.amr) && payload.amr.some((entry: { method?: string }) => entry?.method === 'recovery');
  } catch {
    return false;
  }
}

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, toggleLanguage } = useLanguage();
  const tr = (th: string, en: string) => (language === 'th' ? th : en);
  const [params] = useSearchParams();
  const [adminToken] = useState(() => params.get('token') || '');
  const [recovery] = useState(takeRecoveryLink);
  const [recoveryToken, setRecoveryToken] = useState(recovery.accessToken);
  const [checking, setChecking] = useState(!adminToken && !recovery.accessToken && !recovery.failed && Boolean(supabase));
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [complete, setComplete] = useState(false);

  // Keep reset tokens (?token= and #access_token=) out of the address bar and browser history.
  useEffect(() => {
    recoveryAtLoad = { accessToken: '', failed: false, errorCode: '' };
    if (window.location.hash || window.location.search) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  // The Supabase browser client may consume the link's hash first; fall back to the session it stored.
  useEffect(() => {
    if (!checking || !supabase) return;
    let active = true;
    supabase.auth.getSession()
      .then(({ data }) => {
        const token = data.session?.access_token || '';
        if (active) setRecoveryToken(isRecoveryAccessToken(token) ? token : '');
      })
      .catch(() => undefined)
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [checking]);

  const linkValid = Boolean(adminToken || recoveryToken);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8 || password.length > 72) return setError(tr('รหัสผ่านต้องยาว 8-72 ตัวอักษร', 'Password must be 8-72 characters.'));
    if (password !== confirmPassword) return setError(tr('รหัสผ่านทั้งสองช่องไม่ตรงกัน', 'The two passwords do not match.'));
    setWorking(true);
    try {
      if (adminToken) await api.resetPassword(adminToken, password);
      else await api.resetPasswordWithSupabase(recoveryToken, password);
      try { await supabase?.auth.signOut({ scope: 'local' }); } catch { /* recovery session is already revoked */ }
      setComplete(true);
    } catch (resetError) {
      const message = resetError instanceof Error ? resetError.message : '';
      setError(/invalid|expired|required|linked/i.test(message)
        ? tr('ลิงก์ไม่ถูกต้องหรือหมดอายุแล้ว กรุณาขอลิงก์ใหม่', 'This link is invalid or has expired. Please request a new one.')
        : tr(`เปลี่ยนรหัสผ่านไม่สำเร็จ: ${message}`, `Could not change the password: ${message}`));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-frame login-frame-single">
        <main className="login-panel">
          <div className="login-panel-inner">
            <div className="login-panel-brand">
              <div className="login-brand">
                <span className="login-brand-mark"><Network className="w-5 h-5" aria-hidden="true" /></span>
                <div className="login-brand-name">Network Engineer CTF</div>
              </div>
              <button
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

            {complete ? (
              <>
                <div className="login-notice" role="status">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <p>{tr('เปลี่ยนรหัสผ่านสำเร็จ ระบบออกจากระบบทุกอุปกรณ์แล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่', 'Your password has been changed and all devices were signed out. Sign in with your new password.')}</p>
                </div>
                <button type="button" onClick={() => navigate('/login')} className="login-btn login-btn-primary">
                  <span>{tr('ไปหน้าเข้าสู่ระบบ', 'Go to sign in')}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            ) : checking ? (
              <p className="login-panel-lede" role="status">{tr('กำลังตรวจสอบลิงก์...', 'Checking your link...')}</p>
            ) : !linkValid ? (
              <>
                <div>
                  <h1 className="login-reset-title">{tr('ลิงก์ใช้ไม่ได้', 'This link cannot be used')}</h1>
                  <p className="login-panel-lede">{tr('ลิงก์ตั้งรหัสผ่านใหม่ไม่ถูกต้อง หมดอายุ หรือถูกใช้ไปแล้ว ขอลิงก์ใหม่ได้จากปุ่ม "ลืมรหัสผ่าน?" ในหน้าเข้าสู่ระบบ และใช้ลิงก์จากอีเมลฉบับล่าสุดเท่านั้น', 'The reset link is invalid, expired or already used. Request a new one with "Forgot password?" on the sign-in page, and use only the latest email.')}</p>
                  {recovery.errorCode && (
                    <p className="login-panel-lede">
                      {recovery.errorCode === 'otp_expired'
                        ? tr('สาเหตุ: ลิงก์หมดอายุหรือถูกเปิดไปแล้ว', 'Reason: the link has expired or was already opened.')
                        : tr(`รหัสข้อผิดพลาด: ${recovery.errorCode}`, `Error code: ${recovery.errorCode}`)}
                    </p>
                  )}
                </div>
                <button type="button" onClick={() => navigate('/login')} className="login-btn login-btn-primary">
                  <span>{tr('ไปหน้าเข้าสู่ระบบ', 'Go to sign in')}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <>
                <div>
                  <h1 className="login-reset-title">{tr('ตั้งรหัสผ่านใหม่', 'Set a new password')}</h1>
                  <p className="login-panel-lede">{tr('ลิงก์นี้ใช้ได้ครั้งเดียว เมื่อเปลี่ยนแล้วระบบจะออกจากระบบทุกอุปกรณ์', 'This link works once. Changing your password signs you out on every device.')}</p>
                </div>
                <form onSubmit={submit} className="login-form">
                  <div className="login-field">
                    <label htmlFor="reset-password">{tr('รหัสผ่านใหม่', 'New password')}</label>
                    <div className="login-input login-input-has-action">
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <input
                        id="reset-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        spellCheck={false}
                        autoCapitalize="none"
                        autoCorrect="off"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder={tr('อย่างน้อย 8 ตัวอักษร', 'At least 8 characters')}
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
                  <div className="login-field">
                    <label htmlFor="reset-password-confirm">{tr('ยืนยันรหัสผ่านใหม่', 'Confirm new password')}</label>
                    <div className="login-input">
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <input
                        id="reset-password-confirm"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        spellCheck={false}
                        autoCapitalize="none"
                        autoCorrect="off"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                      />
                    </div>
                  </div>

                  {error && <div className="login-error" role="alert">{error}</div>}

                  <button type="submit" disabled={working} className="login-btn login-btn-primary">
                    <span>{working ? tr('กำลังบันทึก...', 'Saving...') : tr('บันทึกรหัสผ่านใหม่', 'Save new password')}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
