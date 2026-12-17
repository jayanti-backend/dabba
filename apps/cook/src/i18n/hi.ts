import type { MessageKey } from './en';

/** Hindi — stub (UQ-01: launch languages TBD). Missing keys fall back to English. Needs native review. */
export const hi: Partial<Record<MessageKey, string>> = {
  'app.name': 'डब्बा कुक',
  'nav.today': 'आज',
  'nav.menu': 'मेन्यू',
  'nav.capacity': 'क्षमता',
  'nav.earnings': 'कमाई',
  'nav.more': 'और',
  'action.cantCook': 'छुट्टी चाहिए',
  'page.today': 'आज के ऑर्डर',
  'page.earnings': 'कमाई',
  'more.language': 'भाषा',
  'login.phoneTitle': 'लॉग इन',
  'login.phoneLabel': 'मोबाइल नंबर',
  'login.sendCode': 'कोड भेजें',
  'login.verify': 'लॉग इन',
  'meals.count.one': '{n} खाना',
  'meals.count.other': '{n} खाने',
};
