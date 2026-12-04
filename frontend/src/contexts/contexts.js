import { createContext } from "react";

// Context objects live apart from the provider components so hot reload keeps working.
export const AuthContext = createContext(null);
export const SettingsContext = createContext(null);
export const ThemeContext = createContext(null);
