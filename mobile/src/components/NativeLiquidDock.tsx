// Keep UIKit's native Liquid Glass tabs and native navigation/accessibility behavior.
import {useMemo} from 'react';
import {useWindowDimensions} from 'react-native';
import {NativeTabs} from 'expo-router/native-tabs';
import {dueCards} from '../../../shared/domain/reviewQueue';
import {useLibrary} from '../lib/library';
import {ReviewAccessory} from './ReviewAccessory';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';
import {colors} from './ui';
import {useAppearance} from './Appearance';
export function NativeLiquidDock({owner}:{owner:string}){useUiLanguage();const {glass}=useAppearance(),{cards}=useLibrary(),due=useMemo(()=>dueCards(cards).length,[cards]);
 // Short screens need the height. The accessory stays on every tab: removing it on one tab makes UIKit lay the tab bar out differently there.
 const tall=useWindowDimensions().height>=650;
 return (
        <NativeTabs
          key={owner}
          tintColor={colors.text}
          {...(glass?{}:{backgroundColor:colors.surface})}
          labelStyle={{ fontSize: 11 }}
          iconColor={{ default: colors.muted, selected: colors.text }}
          minimizeBehavior="never"
          sidebarAdaptable={false}
        >
          {due>0&&tall&&<NativeTabs.BottomAccessory><ReviewAccessory count={due}/></NativeTabs.BottomAccessory>}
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
            <NativeTabs.Trigger.Label>{t("追加")}</NativeTabs.Trigger.Label>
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
