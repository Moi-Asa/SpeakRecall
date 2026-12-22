import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import {useState, type ReactNode} from "react";
import {designTokens} from "../../../shared/designTokens";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import type { TextInputProps } from "react-native";
import { useAppearance } from "./Appearance";
export const colors = designTokens.colors;
export const {space, radius, type: typography, control} = designTokens;
export function LoadingState(){useUiLanguage();const {reduceMotion}=useAppearance();return <View style={ui.state} accessibilityRole="progressbar" accessibilityLabel={t("読み込み中…")}>{reduceMotion?<Text style={ui.note}>…</Text>:<ActivityIndicator color={colors.text}/>}</View>}
export function EmptyState({title,children}:{title:string;children?:ReactNode}){return <View style={ui.empty}><Text accessibilityRole="header" style={ui.section}>{title}</Text>{children}</View>}
export function SearchField(props:TextInputProps & {label:string}) {
 const [focused,setFocused]=useState(false);
 const {label,onFocus,onBlur,...input}=props;
 return <TextInput {...input} accessibilityLabel={t(label)} placeholderTextColor={colors.muted}
  onFocus={e=>{setFocused(true);onFocus?.(e)}} onBlur={e=>{setFocused(false);onBlur?.(e)}}
  style={[ui.searchInput,focused&&ui.inputFocused,props.style]}/>;
}
export function Button({
  label,
  onPress,
  disabled,
  loading,
  quiet = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  quiet?: boolean;
}) {
 useUiLanguage();
  const { reduceMotion } = useAppearance();
  const [focused,setFocused]=useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={loading ? t("{label}、処理中",{label:t(label)}) : t(label)}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
      style={({pressed})=>[
        ui.button,
        quiet ? ui.secondary : ui.primary,
        pressed&&(quiet?ui.secondaryPressed:ui.primaryPressed),
        focused&&ui.focused,
        (disabled || loading) && ui.disabled,
      ]}
    >
      {loading &&
        (reduceMotion ? (
          <Text style={{ color: quiet ? colors.text : colors.background }}>
            …
          </Text>
        ) : (
          <ActivityIndicator color={quiet ? colors.text : colors.background} />
        ))}
      <Text
        style={[
          ui.buttonLabel,
          { color: quiet ? colors.text : colors.background },
        ]}
      >
        {t(label)}
      </Text>
    </Pressable>
  );
}
export function LinkButton({
  label,
  onPress,
  disabled = false,
  onFocus, onBlur,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  onFocus?:()=>void; onBlur?:()=>void;
}) {
 useUiLanguage();
 const [focused,setFocused]=useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityLabel={t(label)} accessibilityState={{disabled}}
      onFocus={()=>{setFocused(true);onFocus?.()}} onBlur={()=>{setFocused(false);onBlur?.()}}
      onPress={onPress}
      style={({pressed})=>[ui.link,pressed&&ui.secondaryPressed,focused&&ui.focused,disabled&&ui.disabled]}
    >
      <Text style={ui.note}>{t(label)}</Text>
    </Pressable>
  );
}
export function Field({
  label,
  style,
  onFocus,onBlur,
  mark,
  ...props
}: TextInputProps & { label: string; /** Drawn over the input, not its label. */ mark?: ReactNode }) {
 useUiLanguage();
  const { width, height } = useWindowDimensions();
  const [focused,setFocused]=useState(false);
  return (
    <View style={ui.field}>
      <Text style={ui.label}>{t(label)}</Text>
      <View>
      <TextInput
        accessibilityLabel={t(label)}
        multiline
        textAlignVertical="top"
        autoCapitalize="none"
        placeholderTextColor={colors.muted}
        onFocus={e=>{setFocused(true);onFocus?.(e)}} onBlur={e=>{setFocused(false);onBlur?.(e)}}
        style={[
          ui.input,
          { minHeight: width >= 700 ? 160 : height < 650 ? 64 : 110, height: height<650&&width<700?64:undefined },
          focused&&ui.inputFocused,
          props.editable===false&&ui.disabled,
          style,
        ]}
        {...props}
      />
      {mark}
      </View>
    </View>
  );
}
export function Notice({ message }: { message: string }) {
 useUiLanguage();
  return message ? (
    <Text accessibilityRole="alert" style={ui.error}>
      {t(message)}
    </Text>
  ) : null;
}
export {GlassSheet as Sheet} from './GlassSheet';
export const ui = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, gap: space.lg },
  state:{flex:1,minHeight:control.height,alignItems:"center",justifyContent:"center"},
  empty:{gap:space.sm,paddingVertical:space.xl},
  focused:{borderWidth:2,borderColor:colors.focus},
  inputFocused:{borderColor:colors.focus},
  searchInput:{minHeight:control.height,paddingHorizontal:space.md,color:colors.text,backgroundColor:colors.input,borderRadius:radius.input,borderWidth:1,borderColor:colors.controlBorder,...typography.body},
  primaryPressed:{backgroundColor:colors.primaryPressed},
  secondaryPressed:{backgroundColor:colors.pressed},
  scroll: { gap: 16, paddingBottom: 12 },
  title: { ...typography.title, fontWeight: "600", letterSpacing:-0.7, color: colors.text },
  section: { ...typography.section, fontWeight: "600", color: colors.text },
  text: { ...typography.body, color: colors.text },
  note: { ...typography.caption, color: colors.muted },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  field: { gap: 6 },
  label: { ...typography.caption, fontWeight:"500", color: colors.muted },
  input: {
    minHeight: 96,
    maxHeight: 180,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: radius.input,
    fontSize: 16,
    lineHeight: 23,
    color: colors.text,
    backgroundColor: colors.input,
  },
  button: {
    minHeight: control.height,
    borderWidth:2,
    borderColor:"transparent",
    padding: 10,
    borderRadius: radius.pill,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  primary: { backgroundColor: colors.text },
  secondary: {
    backgroundColor: colors.surface,
  },
  buttonLabel: { ...typography.button, fontWeight: "600" },
  disabled: { opacity: 0.45 },
  link: { minHeight: control.minimum,minWidth:control.minimum,borderRadius:radius.small,borderWidth:2,borderColor:"transparent",justifyContent:"center",padding:space.sm },
  error: {
    padding: 12,
    backgroundColor:colors.errorSurface,
    borderRadius: 16,
    color:colors.error,
    fontSize: 13,
    lineHeight: 21,
  },
  card: {
    padding:space.lg,
    borderRadius:radius.card,
    backgroundColor: colors.surface,
    gap: 8,
  },
});
