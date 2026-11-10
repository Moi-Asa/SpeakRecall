import { ActivityIndicator, Platform, Text } from "react-native";
import { Redirect, Tabs } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import NativeApp from "../../features/NativeApp";
import { useSession } from "../../lib/session";
import { useLibrary } from "../../lib/library";
import { colors } from "../../components/ui";

export const unstable_settings = { initialRouteName: "review" };
export default function LearningTabs() {
  const { ready } = useSession(),
    lib = useLibrary();
  if (!ready) return <ActivityIndicator color={colors.text} />;
  if (!lib.owner) return <Redirect href="/" />;
  return (
    <NativeApp>
      {Platform.OS === "ios" ? (
        <NativeTabs
          key={lib.owner}
          tintColor={colors.text}
          backgroundColor={colors.surface}
          labelStyle={{ fontSize: 11 }}
          iconColor={{ default: colors.muted, selected: colors.text }}
          minimizeBehavior="never"
          sidebarAdaptable={false}
        >
          <NativeTabs.Trigger
            name="review"
            disableAutomaticContentInsets
            contentStyle={{ backgroundColor: colors.background }}
          >
            <NativeTabs.Trigger.Label>Review</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon
              sf={{
                default: "rectangle.on.rectangle",
                selected: "rectangle.fill.on.rectangle.fill",
              }}
            />
          </NativeTabs.Trigger>
          <NativeTabs.Trigger
            name="add"
            disableAutomaticContentInsets
            contentStyle={{ backgroundColor: colors.background }}
          >
            <NativeTabs.Trigger.Label>Add Phrase</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf="plus.circle" />
          </NativeTabs.Trigger>
          <NativeTabs.Trigger
            name="phrases"
            disableAutomaticContentInsets
            contentStyle={{ backgroundColor: colors.background }}
          >
            <NativeTabs.Trigger.Label>Phrases</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon
              sf={{
                default: "text.book.closed",
                selected: "text.book.closed.fill",
              }}
            />
          </NativeTabs.Trigger>
        </NativeTabs>
      ) : (
        <Tabs
          key={lib.owner}
          screenOptions={{
            headerShown: false,
            tabBarStyle: {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
            },
            tabBarActiveTintColor: colors.text,
            tabBarInactiveTintColor: colors.muted,
            sceneStyle: { backgroundColor: colors.background },
            tabBarHideOnKeyboard: true,
          }}
        >
          <Tabs.Screen
            name="review"
            options={{
              title: "Review",
              tabBarIcon: ({ color }) => (
                <Text style={{ color, fontSize: 20 }}>▣</Text>
              ),
            }}
          />
          <Tabs.Screen
            name="add"
            options={{
              title: "Add Phrase",
              tabBarIcon: ({ color }) => (
                <Text style={{ color, fontSize: 24 }}>＋</Text>
              ),
            }}
          />
          <Tabs.Screen
            name="phrases"
            options={{
              title: "Phrases",
              tabBarIcon: ({ color }) => (
                <Text style={{ color, fontSize: 22 }}>≡</Text>
              ),
            }}
          />
        </Tabs>
      )}
    </NativeApp>
  );
}
