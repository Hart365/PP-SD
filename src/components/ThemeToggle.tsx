import type { ReactElement } from "react";
import { useTheme } from "../contexts/ThemeContext";

export function ThemeToggle(): ReactElement {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      className="ghost-button"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
    >
      Theme: {theme === "light" ? "Light" : "Dark"}
    </button>
  );
}
