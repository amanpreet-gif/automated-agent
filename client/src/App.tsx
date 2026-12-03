import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Spinner } from "./components/ui";
import { useAuth } from "./contexts/AuthContext";
import AppLayout from "./layouts/AppLayout";
import Activity from "./pages/Activity";
import Automations from "./pages/Automations";
import Chat from "./pages/Chat";
import Dashboard from "./pages/Dashboard";
import Integrations from "./pages/Integrations";
import Inbox from "./pages/Inbox";
import Login from "./pages/Login";
import Notifications from "./pages/Notifications";
import Settings from "./pages/Settings";
import Tasks from "./pages/Tasks";

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8"><Spinner /></div>;
  return user ? <AppLayout /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Protected />}>
          <Route index element={<Dashboard />} />
          <Route path="chat" element={<Chat />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="automations" element={<Automations />} />
          <Route path="integrations" element={<Integrations />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="activity" element={<Activity />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
