import { useRef } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { OtpLoginForm } from '@dabba/ui';
import { auth } from '../lib/api';
import { friendlyError } from '../lib/errors';
import { session, useSession } from '../lib/session';
import { APP_NAME, SIGNUP_ROLE, SIMPLE, authErrors, loginMessages } from '../config';

export function LoginPage() {
  const s = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const challengeId = useRef<string | null>(null);

  if (s.status === 'authenticated') return <Navigate to={from} replace />;

  return (
    <OtpLoginForm
      appName={APP_NAME}
      simple={SIMPLE}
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
      onVerifyCode={async (code) => {
        try {
          const r = await auth.verifyOtp(challengeId.current ?? '', code, SIGNUP_ROLE);
          if (!r.accessToken) throw new Error(authErrors().SIGNUP_ROLE_REQUIRED);
          session.setToken(r.accessToken, r.user);
          navigate(from, { replace: true });
        } catch (e) {
          throw friendlyError(e, authErrors());
        }
      }}
    />
  );
}
