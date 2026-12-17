import { EmptyState, Page, type IconName } from '@dabba/ui';
import { APP_NAME, placeholderCopy } from '../config';

/** Screen shell until the feature task (T-40x) fills it in. */
export function Placeholder({ title, icon = 'box' }: { title: string; icon?: IconName }) {
  const copy = placeholderCopy();
  return (
    <Page title={title} titleSuffix={APP_NAME}>
      <EmptyState icon={icon} title={copy.title}>
        {copy.body}
      </EmptyState>
    </Page>
  );
}
