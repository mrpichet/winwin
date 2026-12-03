import { Navigate, Route, Routes } from 'react-router';
import { ApprovalsPage } from '../features/approvals/ApprovalsPage';
import { CarDetailPage } from '../features/car-detail/CarDetailPage';
import { CarListPage } from '../features/cars/CarListPage';
import { NewCarPage } from '../features/cars/NewCarPage';
import { CostsPage } from '../features/costs/CostsPage';
import { LessonsPage } from '../features/lessons/LessonsPage';
import { MyActionsPage } from '../features/my-actions/MyActionsPage';
import { PrintPage } from '../features/print/PrintPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { WorkflowEvidencePage } from '../features/workflow/WorkflowEvidencePage';
import { EmptyState } from '../components/States';
import { FlowDetailPage, FlowListPage, NewFlowPage } from '../features/flow/FlowPages';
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
      <Route
        path="*"
        element={
          <Layout>
            <Routes>
              {/* หน้าแรกคือรายการ CAR (Dashboard ถูกถอดออกแล้ว) */}
              <Route path="/" element={<Navigate to="/cars" replace />} />
              <Route path="/cars" element={<CarListPage />} />
              <Route path="/cars/new" element={<NewCarPage />} />
              <Route path="/cars/:id" element={<CarDetailPage />} />
              <Route path="/flows" element={<FlowListPage />} />
              <Route path="/flows/new" element={<NewFlowPage />} />
              <Route path="/flows/:id" element={<FlowDetailPage />} />
              <Route path="/approvals" element={<ApprovalsPage />} />
              <Route path="/my-actions" element={<MyActionsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/workflow-evidence" element={<WorkflowEvidencePage />} />
              <Route path="/lessons" element={<LessonsPage />} />
              <Route path="/costs" element={<CostsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<EmptyState title="ไม่พบหน้าที่ต้องการ" />} />
            </Routes>
          </Layout>
        }
      />
    </Routes>
  );
}
