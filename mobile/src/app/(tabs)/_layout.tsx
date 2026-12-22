import {uiText as t,useUiLanguage} from "../../lib/uiLanguage";
import { ActivityIndicator, Platform, Text } from "react-native";
import { Redirect, Tabs } from "expo-router";
import {NativeLiquidDock} from "../../components/NativeLiquidDock";
import {LiquidDock} from "../../components/LiquidDock";
import NativeApp from "../../features/NativeApp";
import { Guide } from "../../components/Guide";
import { useSession } from "../../lib/session";
import { useLibrary } from "../../lib/library";
import { colors } from "../../components/ui";

export const unstable_settings = { initialRouteName: "review" };
export default function LearningTabs() {
  useUiLanguage();
  const { ready } = useSession(),
    lib = useLibrary();
  if (!ready) return <ActivityIndicator color={colors.text} />;
  if (!lib.owner) return <Redirect href="/" />;
  return (
    <NativeApp>
      <Guide>
      {Platform.OS === "ios" ? (
        <NativeLiquidDock owner={lib.owner}/>
      ) : (
        <Tabs
          key={lib.owner}
          tabBar={({state,descriptors,emitter,navigateToTab})=><LiquidDock label={t('メインナビゲーション')} selected={state.index} items={state.routes.map(route=>({id:route.key,label:String(descriptors[route.key].options.title??route.name),onSelect:()=>{const event=emitter.emit({type:'tabPress',target:route.key,canPreventDefault:true});if(!event.defaultPrevented)navigateToTab(route.key)}}))}/>}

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
              title: t("復習"),
              tabBarIcon: ({ color }) => (
                <Text style={{ color, fontSize: 20 }}>▣</Text>
              ),
            }}
          />
          <Tabs.Screen
            name="add"
            options={{
              title: t("フレーズ追加"),
              tabBarIcon: ({ color }) => (
                <Text style={{ color, fontSize: 24 }}>＋</Text>
              ),
            }}
          />
          <Tabs.Screen
            name="phrases"
            options={{
              title: t("フレーズ一覧"),
              tabBarIcon: ({ color }) => (
                <Text style={{ color, fontSize: 22 }}>≡</Text>
              ),
            }}
          />
        </Tabs>
      )}
      </Guide>
    </NativeApp>
  );
}
