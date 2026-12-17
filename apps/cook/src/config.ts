import type { OtpLoginMessages } from '@dabba/ui';
import { defaultAuthErrors } from './lib/errors';
import { t } from './i18n';

export const APP_NAME = 'Dabba Cook';
export const SIMPLE = true;
export const SIGNUP_ROLE: string | undefined = 'cook';

export const loginMessages = (): Partial<OtpLoginMessages> => ({
  phoneTitle: t('login.phoneTitle'),
  codeTitle: t('login.codeTitle'),
  phoneLabel: t('login.phoneLabel'),
  phoneHint: t('login.phoneHint'),
  phoneInvalid: t('login.phoneInvalid'),
  sendCode: t('login.sendCode'),
  codeLabel: t('login.codeLabel'),
  codeHint: (phone) => t('login.codeHint', { phone }),
  codeInvalid: t('login.codeInvalid'),
  verify: t('login.verify'),
  resend: t('login.resend'),
  resendIn: (s) => t('login.resendIn', { s }),
  changeNumber: t('login.changeNumber'),
  genericError: t('login.error'),
});

export const authErrors = (): Record<string, string> => ({
  ...defaultAuthErrors,
  RATE_LIMITED: t('error.RATE_LIMITED'),
  OTP_RATE_LIMITED: t('error.RATE_LIMITED'),
  OTP_INVALID: t('error.OTP_INVALID'),
  OTP_EXPIRED: t('error.OTP_EXPIRED'),
  OTP_ATTEMPTS_EXCEEDED: t('error.OTP_ATTEMPTS_EXCEEDED'),
  USER_BLOCKED: t('error.USER_BLOCKED'),
  ROLE_CONFLICT: t('error.ROLE_CONFLICT'),
  NETWORK: t('error.NETWORK'),
});

export const placeholderCopy = () => ({ title: t('placeholder.title'), body: t('placeholder.body') });
