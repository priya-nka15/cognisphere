import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { CataloguePage } from './pages/CataloguePage';
import { CirculationDeskPage } from './pages/CirculationDeskPage';
import { MyLoansPage } from './pages/MyLoansPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { SmartSearchPage } from './pages/SmartSearchPage';
import { AssistantPage } from './pages/AssistantPage';
import { LearningStudioPage } from './pages/LearningStudioPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DocumentsManagerPage } from './pages/DocumentsManagerPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-slate-50 flex flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              {/* Public Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Protected Routes for All Authenticated Users */}
              <Route element={<ProtectedRoute />}>
                <Route path="/catalogue" element={<CataloguePage />} />
                <Route path="/smart-search" element={<SmartSearchPage />} />
                <Route path="/assistant" element={<AssistantPage />} />
                <Route path="/studio" element={<LearningStudioPage />} />
                <Route path="/my-loans" element={<MyLoansPage />} />
              </Route>

              {/* Librarian / Admin Protected Routes */}
              <Route element={<ProtectedRoute allowedRoles={['librarian', 'admin']} />}>
                <Route path="/circulation" element={<CirculationDeskPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/documents" element={<DocumentsManagerPage />} />
              </Route>

              {/* Admin-Only Protected Routes */}
              <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
              </Route>

              {/* Default Redirect */}
              <Route path="*" element={<Navigate to="/catalogue" replace />} />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
