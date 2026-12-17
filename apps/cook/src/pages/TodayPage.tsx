import { Link } from 'react-router';
import { EmptyState, Icon, Page } from '@dabba/ui';
import { APP_NAME } from '../config';
import { t, type MessageKey } from '../i18n';

/** Today / Capacity: persistent "I can't cook" big action (app-cook.md §5). Board content: T-402. */
export function BoardPage({ titleKey }: { titleKey: MessageKey }) {
  return (
    <Page title={t(titleKey)} titleSuffix={APP_NAME}>
      <EmptyState icon="utensils" title={t('placeholder.title')}>
        {t('placeholder.body')}
      </EmptyState>
      <Link to="/unavailable" className="btn btn-s btn-xl btn-block bigaction">
        <Icon name="x" large />
        {t('action.cantCook')}
      </Link>
    </Page>
  );
}
