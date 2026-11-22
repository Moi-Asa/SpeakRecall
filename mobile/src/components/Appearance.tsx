import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import {
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { shouldUseNativeGlass } from "../lib/glassPolicy";

const Context = createContext({ glass: false, reduceMotion: true });
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [transparency, setTransparency] = useState<boolean | null>(null);
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let alive = true,
      transparencyVersion = 0,
      motionVersion = 0;
    const transparencyListener = AccessibilityInfo.addEventListener(
      "reduceTransparencyChanged",
      (value) => {
        transparencyVersion++;
        setTransparency(value);
      },
    );
    const motionListener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        motionVersion++;
        setReduceMotion(value);
      },
    );
    if (typeof AccessibilityInfo.isReduceTransparencyEnabled === "function")
      void AccessibilityInfo.isReduceTransparencyEnabled()
        .then((value) => {
          if (alive && transparencyVersion === 0) setTransparency(value);
        })
        .catch(() => {});
    if (typeof AccessibilityInfo.isReduceMotionEnabled === "function")
      void AccessibilityInfo.isReduceMotionEnabled()
        .then((value) => {
          if (alive && motionVersion === 0) setReduceMotion(value);
        })
        .catch(() => {});
    return () => {
      alive = false;
      transparencyListener.remove();
      motionListener.remove();
    };
  }, []);
  let apiAvailable = false,
    designAvailable = false;
  if (Platform.OS === "ios")
    try {
      apiAvailable = isGlassEffectAPIAvailable();
      designAvailable = isLiquidGlassAvailable();
    } catch {
      /* Unsupported native runtimes use the solid surface. */
    }
  return (
    <Context.Provider
      value={{
        glass: shouldUseNativeGlass(
          Platform.OS,
          apiAvailable,
          designAvailable,
          transparency,
        ),
        reduceMotion,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useAppearance = () => useContext(Context);
/** Local component previews only; never changes a device accessibility setting. */
export function AppearancePreview({children,reduceMotion,solid}:{children:ReactNode;reduceMotion:boolean;solid:boolean}){
 const current=useAppearance();return <Context.Provider value={{reduceMotion:current.reduceMotion||reduceMotion,glass:current.glass&&!solid}}>{children}</Context.Provider>;
}
