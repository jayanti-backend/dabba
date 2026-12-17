import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { AuthCard, Button, Field, OtpLoginForm } from '@dabba/ui';
import { auth } from '../lib/api';
import { friendlyError } from '../lib/errors';
import { session, useSession } from '../lib/session';
import { APP_NAME, authErrors, loginMessages } from '../config';

/** Admin login = phone OTP + TOTP (security-addendum SEC-03). */
export function LoginPage() {
  const s = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const challengeId = useRef<string | null>(null);
  const [totpChallenge, setTotpChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (s.status === 'authenticated') return <Navigate to={from} replace />;

  const done = (accessToken: string, user: unknown) => {
    session.setToken(accessToken, user);
    navigate(from, { replace: true });
  };

  if (totpChallenge) {
    const submit = async (e: FormEvent) => {
      e.preventDefault();
      if (!/^\d{6}$/.test(code)) {
        setError('Enter the 6-digit code from your authenticator app.');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const r = await auth.verifyTotp(totpChallenge, code);
        if (!r.accessToken) throw new Error(authErrors().TOTP_INVALID);
        done(r.accessToken, r.user);
      } catch (err) {
        setError(friendlyError(err, authErrors()).message);
        setBusy(false);
      }
    };
    return (
      <AuthCard appName={APP_NAME} title="Authenticator code">
        <form className="col" onSubmit={submit} noValidate>
          <Field
            label="6-digit code"
            hint="Open your authenticator app and enter the current code for Dabba Admin."
            error={error ?? undefined}
            className="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <Button type="submit" block loading={busy}>
            Verify
          </Button>
        </form>
      </AuthCard>
    );
  }

  return (
    <OtpLoginForm
      appName={APP_NAME}
      messages={loginMessages()}
      onRequestCode={async (phone) => {
        try {
          const r = await auth.requestOtp(phone);
          challengeId.current = r.challengeId;
          return { resendAfterSec: r.resendAfterSec };
        } catch (e) {
          throw friendlyError(e, authErrors());
        }
      }}
      onVerifyCode={async (otp) => {
        try {
          const r = await auth.verifyOtp(challengeId.current ?? '', otp);
          if (r.totpRequired && r.totpChallengeId) {
            setTotpChallenge(r.totpChallengeId);
            return;
          }
          if (!r.accessToken) throw new Error(authErrors().NOT_ADMIN);
          done(r.accessToken, r.user);
        } catch (e) {
          throw friendlyError(e, authErrors());
        }
      }}
    />
  );
}
