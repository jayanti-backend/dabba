import type { OtpLoginMessages } from '@dabba/ui';
import { defaultAuthErrors } from './lib/errors';

export const APP_NAME = 'Dabba Admin';
export const SIMPLE = false;
/** Admin users are provisioned; never self-sign-up. */
export const SIGNUP_ROLE: string | undefined = undefined;
export const loginMessages = (): Partial<OtpLoginMessages> => ({ phoneTitle: 'Admin log in' });
export const authErrors = () => defaultAuthErrors;
export const placeholderCopy = () => ({ title: 'Nothing here yet', body: 'This screen is built in T-404.' });
