import { router, useIsFocused } from "expo-router";
import { ScreenFrame } from "../../components/ScreenFrame";
import Review from "../../features/Review";
export default function ReviewScreen() {
  const focused = useIsFocused();
  return (
    <ScreenFrame>
      {focused && <Review onAdd={() => router.navigate("/(tabs)/add")} />}
    </ScreenFrame>
  );
}
