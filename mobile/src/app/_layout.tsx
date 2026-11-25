import {useEffect} from 'react';
import {loadUiLanguage} from '../lib/uiLanguage';
import { DarkTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SessionProvider } from "../lib/session";
import { LibraryProvider } from "../lib/library";
import { AppearanceProvider } from "../components/Appearance";
import { colors } from "../components/ui";
import { TourGate } from "../components/Tour";

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.text,
  },
};
export default function RootLayout() {
  useEffect(()=>{void loadUiLanguage();},[]);
  return (
    <SessionProvider>
      <LibraryProvider>
        <AppearanceProvider>
          <ThemeProvider value={navigationTheme}>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
              }}
            />
            <TourGate />
          </ThemeProvider>
        </AppearanceProvider>
      </LibraryProvider>
    </SessionProvider>
  );
}
