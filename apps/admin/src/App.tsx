import { Route, Routes } from 'react-router';
import { Layout } from './Layout';
import { LoginPage } from './pages/LoginPage';
import { Placeholder } from './pages/Placeholder';
import { RequireAuth } from './RequireAuth';

/** Routes per docs/specs/app-admin.md §5. Screens are filled in by T-404. */
export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Placeholder title="Dashboard" icon="chart" />} />
        <Route path="exceptions" element={<Placeholder title="Exceptions" icon="alert" />} />
        <Route path="cooks" element={<Placeholder title="Cooks" icon="utensils" />} />
        <Route path="cooks/:cookId" element={<Placeholder title="Cook" icon="utensils" />} />
        <Route path="customers" element={<Placeholder title="Customers" icon="user" />} />
        <Route path="customers/:customerId" element={<Placeholder title="Customer" icon="user" />} />
        <Route path="riders" element={<Placeholder title="Riders" icon="bike" />} />
        <Route path="routes" element={<Placeholder title="Routes" icon="list" />} />
        <Route path="reallocations" element={<Placeholder title="Reallocations" icon="refresh" />} />
        <Route path="reallocations/:runId" element={<Placeholder title="Reallocation run" icon="refresh" />} />
        <Route path="complaints" element={<Placeholder title="Complaints" icon="info" />} />
        <Route path="complaints/:complaintId" element={<Placeholder title="Complaint" icon="info" />} />
        <Route path="containers" element={<Placeholder title="Containers" icon="box" />} />
        <Route path="finance/ledger" element={<Placeholder title="Ledger" icon="wallet" />} />
        <Route path="finance/payouts" element={<Placeholder title="Payouts" icon="wallet" />} />
        <Route path="finance/refunds" element={<Placeholder title="Refunds" icon="wallet" />} />
        <Route path="finance/reconciliation" element={<Placeholder title="Reconciliation" icon="check" />} />
        <Route path="finance/reports" element={<Placeholder title="Reports" icon="chart" />} />
        <Route path="policies" element={<Placeholder title="Policies" icon="settings" />} />
        <Route path="audit" element={<Placeholder title="Audit log" icon="shield" />} />
        <Route path="jobs" element={<Placeholder title="Jobs" icon="clock" />} />
        <Route path="*" element={<Placeholder title="Page not found" icon="search" />} />
      </Route>
    </Routes>
  );
}
