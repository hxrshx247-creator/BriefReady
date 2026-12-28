import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "briefready.theme";

/** index.html sets data-theme before the first paint. This keeps it in step afterwards. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"));

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#121830" : "#f8f5ed");
  }, [theme]);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private windows can block storage. The switch still works for this visit.
    }
    setTheme(next);
  };
  return { theme, toggle };
}
