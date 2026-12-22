import { Navigate, Route, Routes } from 'react-router';
import { CarDetailPage } from '../features/car-detail/CarDetailPage';
import { PrintPage } from '../features/print/PrintPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { EmptyState } from '../components/States';
import { ActionProposalDetailPage } from '../features/flow/ActionProposalDetailPage';
import { FlowDatabasePage, FlowDetailPage, NewFlowPage } from '../features/flow/FlowPages';
import { FlowEffectivenessPrintPage } from '../features/flow/FlowEffectivenessPrintPage';
import { Layout } from './Layout';

/**
 * เส้นทางทั้งหมดของ SPA (หน้าพิมพ์ไม่มีเมนู).
 * @returns JSX
 */
export function App() {
  // Step 1: กำหนดเส้นทาง
  return (
    <Routes>
      <Route path="/cars/:id/print" element={<PrintPage />} />
      <Route path="/flows/:id/effectiveness/print" element={<FlowEffectivenessPrintPage />} />
      <Route
        path="*"
        element={
          <Layout>
            <Routes>
              <Route path="/" element={<Navigate to="/flows/organization" replace />} />
              <Route path="/cars/:id" element={<CarDetailPage />} />
              <Route path="/flows" element={<Navigate to="/flows/organization" replace />} />
              <Route path="/flows/organization" element={<FlowDatabasePage category="organization" />} />
              <Route path="/flows/project" element={<FlowDatabasePage category="project" />} />
              <Route path="/flows/product-service" element={<FlowDatabasePage category="product_service" />} />
              <Route path="/flows/new" element={<NewFlowPage />} />
              <Route path="/flows/:id/action-proposals/:apId" element={<ActionProposalDetailPage />} />
              <Route path="/flows/:id" element={<FlowDetailPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<EmptyState title="ไม่พบหน้าที่ต้องการ" />} />
            </Routes>
          </Layout>
        }
      />
    </Routes>
  );
}
