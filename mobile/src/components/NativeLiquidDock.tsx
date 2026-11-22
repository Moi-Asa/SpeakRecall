// Keep UIKit's native Liquid Glass tabs and native navigation/accessibility behavior.
import {NativeTabs} from 'expo-router/native-tabs';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';
import {colors} from './ui';
export function NativeLiquidDock({owner}:{owner:string}){useUiLanguage();return (
        <NativeTabs
          key={owner}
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
            <NativeTabs.Trigger.Label>{t("復習")}</NativeTabs.Trigger.Label>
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
            <NativeTabs.Trigger.Label>{t("フレーズ追加")}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf="plus.circle" />
          </NativeTabs.Trigger>
          <NativeTabs.Trigger
            name="phrases"
            disableAutomaticContentInsets
            contentStyle={{ backgroundColor: colors.background }}
          >
            <NativeTabs.Trigger.Label>{t("フレーズ一覧")}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon
              sf={{
                default: "text.book.closed",
                selected: "text.book.closed.fill",
              }}
            />
          </NativeTabs.Trigger>
        </NativeTabs>);}
