import { Button, Card, Page, Select } from '@dabba/ui';
import { auth } from '../lib/api';
import { APP_NAME } from '../config';
import { LOCALES, setLocale, t, useLocale, type Locale } from '../i18n';

export function MorePage() {
  const locale = useLocale();
  return (
    <Page title={t('page.more')} titleSuffix={APP_NAME}>
      <Card>
        <Select
          label={t('more.language')}
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
          options={Object.entries(LOCALES).map(([value, l]) => ({ value, label: l.label }))}
        />
      </Card>
      <Button variant="secondary" size="lg" block icon="logout" onClick={() => void auth.logout()}>
        {t('more.logout')}
      </Button>
    </Page>
  );
}
