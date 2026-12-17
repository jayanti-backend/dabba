import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './Layout';
import { LoginPage } from './pages/LoginPage';
import { MorePage } from './pages/MorePage';
import { Placeholder } from './pages/Placeholder';
import { BoardPage } from './pages/TodayPage';
import { RequireAuth } from './RequireAuth';
import { t, useLocale } from './i18n';

/** Routes per docs/specs/app-cook.md §5. Screens are filled in by T-402. */
export function App() {
  useLocale();
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/login/verify" element={<Navigate to="/login" replace />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<BoardPage titleKey="page.today" />} />
        <Route path="onboarding/:step" element={<Placeholder title={t('page.onboarding')} icon="utensils" />} />
        <Route path="status" element={<Placeholder title={t('page.status')} icon="shield" />} />
        <Route path="tomorrow" element={<Placeholder title={t('page.tomorrow')} icon="calendar" />} />
        <Route path="menu" element={<Placeholder title={t('page.menu')} icon="utensils" />} />
        <Route path="menu/dishes/:itemId?" element={<Placeholder title={t('page.dish')} icon="utensils" />} />
        <Route path="prices" element={<Placeholder title={t('page.prices')} icon="wallet" />} />
        <Route path="capacity" element={<BoardPage titleKey="page.capacity" />} />
        <Route path="unavailable" element={<Placeholder title={t('page.unavailable')} icon="x" />} />
        <Route path="unavailable/list" element={<Placeholder title={t('page.unavailableList')} icon="calendar" />} />
        <Route path="earnings" element={<Placeholder title={t('page.earnings')} icon="wallet" />} />
        <Route path="earnings/payouts/:payoutId" element={<Placeholder title={t('page.payout')} icon="wallet" />} />
        <Route path="inbox" element={<Placeholder title={t('page.inbox')} icon="bell" />} />
        <Route path="more" element={<MorePage />} />
        <Route path="*" element={<Placeholder title={t('page.notFound')} icon="search" />} />
      </Route>
    </Routes>
  );
}
