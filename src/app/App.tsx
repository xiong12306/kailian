import { useEffect, useState, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getSettings, useProfile, useSettings } from "../db";
import { ErrorNote, ToastProvider } from "../ui";
import { ErrorBoundary } from "./ErrorBoundary";
import { TabLayout } from "./TabLayout";
import WelcomePage from "../features/onboarding/WelcomePage";
import TodayPage from "../features/today/TodayPage";
import TrainingPage from "../features/training/TrainingPage";
import WorkoutPage from "../features/training/WorkoutPage";
import HistoryPage from "../features/training/HistoryPage";
import ExercisePage from "../features/training/ExercisePage";
import LibraryPage from "../features/training/LibraryPage";
import ActivityPage from "../features/training/ActivityPage";
import NutritionPage from "../features/nutrition/NutritionPage";
import MePage from "../features/settings/MePage";
import SettingsPage from "../features/settings/SettingsPage";
import PlanPage from "../features/settings/PlanPage";
import ProfilePage from "../features/settings/ProfilePage";
import BodyPage from "../features/body/BodyPage";
import ReviewPage from "../features/review/ReviewPage";
import FormPage from "../features/form/FormPage";
import AccountPage from "../features/account/AccountPage";

/** Applies the theme from settings and makes sure the settings row exists. */
function useThemeAndSettings(): unknown {
  const settings = useSettings();
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (settings === null) getSettings().catch(setError);
  }, [settings]);

  useEffect(() => {
    if (!settings) return;
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", settings.theme === "dark" ? "#0E1014" : "#F6F7F9");
  }, [settings]);

  return error;
}

/**
 * Sends everyone without a profile to /welcome, and everyone with one away from it. /account stays open without a
 * profile: signing in is how an existing account's profile gets onto a new device.
 */
function ProfileGate({ children }: { children: ReactNode }) {
  const profile = useProfile();
  const { pathname } = useLocation();
  if (profile === undefined) return null;
  const onWelcome = pathname === "/welcome";
  if (profile === null && !onWelcome && pathname !== "/account") return <Navigate to="/welcome" replace />;
  if (profile !== null && onWelcome) return <Navigate to="/" replace />;
  return children;
}

function AppRoutes() {
  return (
    <ProfileGate>
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/training/workout/:id" element={<WorkoutPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route element={<TabLayout />}>
          <Route path="/" element={<TodayPage />} />
          <Route path="/training" element={<TrainingPage />} />
          <Route path="/training/history" element={<HistoryPage />} />
          <Route path="/training/exercises" element={<LibraryPage />} />
          <Route path="/training/exercise/:id" element={<ExercisePage />} />
          <Route path="/training/activity" element={<ActivityPage />} />
          <Route path="/nutrition" element={<NutritionPage />} />
          <Route path="/me" element={<MePage />} />
          <Route path="/me/body" element={<BodyPage />} />
          <Route path="/me/review" element={<ReviewPage />} />
          <Route path="/me/form" element={<FormPage />} />
          <Route path="/me/settings" element={<SettingsPage />} />
          <Route path="/me/plan" element={<PlanPage />} />
          <Route path="/me/profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ProfileGate>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}

function AppShell() {
  const settingsError = useThemeAndSettings();
  return (
    <HashRouter>
      <ToastProvider>
        {settingsError !== null && (
          <div className="mx-auto max-w-[480px] px-5 pt-5">
            <ErrorNote error={settingsError} title="读取设置失败" />
          </div>
        )}
        <AppRoutes />
      </ToastProvider>
    </HashRouter>
  );
}
