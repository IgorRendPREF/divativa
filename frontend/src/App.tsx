import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/auth-context";
import { Layout } from "./components/layout/layout";
import { Login } from "./pages/login";
import { Register } from "./pages/register";
import { ForgotPassword } from "./pages/forgot-password";
import { Dashboard } from "./pages/dashboard";
import { Devedores } from "./pages/devedores";
import { Calculadora } from "./pages/calculadora";
import { UsersPage } from "./pages/users";
import { AuditLogsPage } from "./pages/audit-logs";
import { ConfigPage } from "./pages/config";
import { Loader2 } from "lucide-react";

// Componente para proteger rotas privadas
const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-2 text-textSecondary">
        <Loader2 className="animate-spin text-accent" size={32} />
        <span className="text-xs uppercase tracking-wider">Verificando Credenciais...</span>
      </div>
    );
  }

  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
};

// Componente para redirecionar usuários já logados que tentam acessar telas públicas
const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return null;

  return !isAuthenticated ? <>{children}</> : <Navigate to="/dashboard" replace />;
};

// Componente para proteger rotas por nível de acesso (Role)
const RoleRoute: React.FC<{ children: React.ReactNode; allowedRoles: string[] }> = ({ children, allowedRoles }) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-2 text-textSecondary">
        <Loader2 className="animate-spin text-accent" size={32} />
        <span className="text-xs uppercase tracking-wider">Verificando Permissões...</span>
      </div>
    );
  }

  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Rotas Públicas */}
          <Route
            path="/login"
            element={
              <PublicRoute>
                <Login />
              </PublicRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicRoute>
                <Register />
              </PublicRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PublicRoute>
                <ForgotPassword />
              </PublicRoute>
            }
          />

          {/* Rotas Privadas (Envoltas por Layout do Painel de Controle) */}
          <Route
            path="/"
            element={
              <PrivateRoute>
                <Layout />
              </PrivateRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="devedores" element={<Devedores />} />
            <Route path="calculadora" element={<Calculadora />} />
            <Route
              path="users"
              element={
                <RoleRoute allowedRoles={["admin"]}>
                  <UsersPage />
                </RoleRoute>
              }
            />
            <Route
              path="audit-logs"
              element={
                <RoleRoute allowedRoles={["admin", "divida_ativa"]}>
                  <AuditLogsPage />
                </RoleRoute>
              }
            />
            <Route
              path="config"
              element={
                <RoleRoute allowedRoles={["admin", "divida_ativa"]}>
                  <ConfigPage />
                </RoleRoute>
              }
            />
          </Route>

          {/* Fallback de 404 */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
