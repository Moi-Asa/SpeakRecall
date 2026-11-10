import { Redirect } from "expo-router";
import NativeApp from "../features/NativeApp";
export default function Entry() {
  return (
    <NativeApp>
      <Redirect href="/(tabs)/review" />
    </NativeApp>
  );
}
