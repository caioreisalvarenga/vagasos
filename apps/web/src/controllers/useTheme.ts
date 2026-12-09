import { useEffect, useState } from "react";

type Theme = "dark" | "light";
const KEY = "vagaos-theme";
const EVENT = "vagaos-theme-change";

function getTheme(): Theme {
  const stored = localStorage.getItem(KEY);
  return stored === "light" ? "light" : "dark";
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(getTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    localStorage.setItem(KEY, theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#020617" : "#f8fafc");
  }, [theme]);

  useEffect(() => {
    const onChange = () => setThemeState(getTheme());
    window.addEventListener(EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);

  const setTheme = (t: Theme) => {
    localStorage.setItem(KEY, t);
    setThemeState(t);
    window.dispatchEvent(new Event(EVENT));
  };

  return {
    theme,
    toggle: () => setTheme(getTheme() === "dark" ? "light" : "dark"),
    setTheme
  };
}
