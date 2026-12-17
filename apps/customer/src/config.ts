import type { OtpLoginMessages } from '@dabba/ui';
import { defaultAuthErrors } from './lib/errors';

export const APP_NAME = 'Dabba';
export const SIMPLE = false;
export const SIGNUP_ROLE: string | undefined = 'customer';
export const loginMessages = (): Partial<OtpLoginMessages> => ({});
export const authErrors = () => defaultAuthErrors;
export const placeholderCopy = () => ({
  title: 'Nothing here yet',
  body: 'This screen is being cooked up. Check back soon.',
});
