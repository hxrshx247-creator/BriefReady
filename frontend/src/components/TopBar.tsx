import type { ReactNode } from "react";
import type { Theme } from "../lib/theme";
import { Moon, Sun } from "./icons";

interface Props {
  theme: Theme;
  onTheme: () => void;
  onHome: () => void;
  children?: ReactNode;
}

export function TopBar({ theme, onTheme, onHome, children }: Props) {
  return (
    <header className="bar">
      <div className="bar-inner">
        <button className="brand" onClick={onHome} aria-label="BriefReady, start page">
          BriefReady
        </button>
        {children}
        <button className="icon-button" onClick={onTheme} aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}>
          {theme === "dark" ? <Sun /> : <Moon />}
        </button>
      </div>
    </header>
  );
}
