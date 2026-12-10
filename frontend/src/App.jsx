//TCSS 460 Group 3 Phase 3 - React frontend
// Routes: Search (/), My Plan, Favorites, Preferences and the AI Planner, all inside one shared layout.
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import SearchPage from "./pages/SearchPage.jsx";
import MyPlan from "./pages/MyPlan.jsx";
import Favorites from "./pages/Favorites.jsx";
import Preferences from "./pages/Preferences.jsx";
import AiPlanner from "./pages/AiPlanner.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<SearchPage />} />
        <Route path="plan" element={<MyPlan />} />
        <Route path="favorites" element={<Favorites />} />
        <Route path="preferences" element={<Preferences />} />
        <Route path="ai" element={<AiPlanner />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
