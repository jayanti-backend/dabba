import type { OtpLoginMessages } from '@dabba/ui';
import { defaultAuthErrors } from './lib/errors';

export const APP_NAME = 'Dabba Rider';
export const SIMPLE = true;
/** Riders are created by ops; login never self-signs-up. */
export const SIGNUP_ROLE: string | undefined = undefined;
export const loginMessages = (): Partial<OtpLoginMessages> => ({ verify: 'Log in' });
export const authErrors = () => defaultAuthErrors;
export const placeholderCopy = () => ({ title: 'Nothing here yet', body: 'This screen is coming soon.' });
