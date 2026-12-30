import { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ChatPage from './pages/ChatPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';

export default function App() {
  const [darkMode, setDarkMode] = useState(() =>
    document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('alumnx_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('alumnx_theme', 'light');
    }
  }, [darkMode]);

  const toggleTheme = () => setDarkMode((prev) => !prev);

  return (
    <Routes>
      <Route path="/" element={<ChatPage darkMode={darkMode} onToggleTheme={toggleTheme} />} />
      <Route path="/dashboard" element={<DashboardPage darkMode={darkMode} onToggleTheme={toggleTheme} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
