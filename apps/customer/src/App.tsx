import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './Layout';
import { LoginPage } from './pages/LoginPage';
import { Placeholder } from './pages/Placeholder';
import { RequireAuth } from './RequireAuth';

/** Routes per docs/specs/app-customer.md §5. Screens are filled in by T-401. */
export function App() {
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
        <Route index element={<Placeholder title="Today" icon="home" />} />
        <Route path="onboarding" element={<Placeholder title="Welcome" icon="user" />} />
        <Route path="discover" element={<Placeholder title="Find a cook" icon="search" />} />
        <Route path="cooks/:cookId" element={<Placeholder title="Cook profile" icon="utensils" />} />
        <Route path="subscribe/:cookId" element={<Placeholder title="Choose your plan" icon="calendar" />} />
        <Route path="subscribe/done/:subscriptionId" element={<Placeholder title="You're subscribed" icon="check" />} />
        <Route path="pay/:paymentId" element={<Placeholder title="Payment" icon="wallet" />} />
        <Route path="trial/:cookId" element={<Placeholder title="Book a trial meal" icon="utensils" />} />
        <Route path="calendar" element={<Placeholder title="Upcoming meals" icon="calendar" />} />
        <Route path="subscriptions/:id" element={<Placeholder title="Subscription" icon="list" />} />
        <Route path="subscriptions/:id/seats" element={<Placeholder title="Shared seats" icon="user" />} />
        <Route path="invites" element={<Placeholder title="Invites" icon="bell" />} />
        <Route path="seat/:seatId/preferences" element={<Placeholder title="Meal preferences" icon="leaf" />} />
        <Route path="wallet" element={<Placeholder title="Wallet" icon="wallet" />} />
        <Route path="payments" element={<Placeholder title="Payments" icon="wallet" />} />
        <Route path="support" element={<Placeholder title="Help" icon="info" />} />
        <Route path="support/new" element={<Placeholder title="Report an issue" icon="alert" />} />
        <Route path="support/:complaintId" element={<Placeholder title="Complaint" icon="info" />} />
        <Route path="rate/:orderId" element={<Placeholder title="Rate your meal" icon="check" />} />
        <Route path="referrals" element={<Placeholder title="Refer a friend" icon="user" />} />
        <Route path="inbox" element={<Placeholder title="Notifications" icon="bell" />} />
        <Route path="profile" element={<Placeholder title="Profile" icon="user" />} />
        <Route path="*" element={<Placeholder title="Page not found" icon="search" />} />
      </Route>
    </Routes>
  );
}
