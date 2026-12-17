import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './Layout';
import { LoginPage } from './pages/LoginPage';
import { Placeholder } from './pages/Placeholder';
import { RequireAuth } from './RequireAuth';

/** Routes per docs/specs/app-rider.md §5. Screens + offline outbox are T-403. */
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
        <Route index element={<Placeholder title="Today's route" icon="list" />} />
        <Route path="pickup/:kitchenId" element={<Placeholder title="Pickup" icon="box" />} />
        <Route path="drop/:orderId" element={<Placeholder title="Drop" icon="bike" />} />
        <Route path="drop/:orderId/proof" element={<Placeholder title="Proof of delivery" icon="check" />} />
        <Route path="drop/:orderId/failed" element={<Placeholder title="Couldn't deliver" icon="alert" />} />
        <Route path="sync" element={<Placeholder title="Sync" icon="refresh" />} />
        <Route path="containers" element={<Placeholder title="Boxes" icon="box" />} />
        <Route path="profile" element={<Placeholder title="Me" icon="user" />} />
        <Route path="*" element={<Placeholder title="Page not found" icon="search" />} />
      </Route>
    </Routes>
  );
}
