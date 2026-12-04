import { useTheme } from "../contexts/ThemeContext";

export function ThemeToggle(): JSX.Element {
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
