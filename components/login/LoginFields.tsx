import { Ionicons } from "@expo/vector-icons";
import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  BackHandler,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  type TextInputInstance,
  type TextInputProps,
  View,
  type ViewInstance,
} from "react-native";
import { Input } from "@/components/common/Input";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { enableTVMenuKeyInterception } from "@/hooks/useTVBackPress";
import {
  getPublicLoginUsers,
  type LoginUser,
} from "@/utils/jellyfin/publicUsers";
import { requestTVFocus } from "@/utils/requestTVFocus";
import { scaleSize } from "@/utils/scaleSize";
import { TVInput } from "./TVInput";

type Credentials = { username: string; password: string };
interface Props {
  serverUrl: string;
  credentials: Credentials;
  setCredentials: Dispatch<SetStateAction<Credentials>>;
  usernameProps?: Pick<TextInputProps, "testID" | "maxLength">;
  passwordProps?: Pick<
    TextInputProps,
    "testID" | "maxLength" | "onSubmitEditing"
  >;
  gap: number;
  disabled: boolean;
}

// Keep suggestions local to this form, out of the persisted query cache.
function useLoginUsers(serverUrl: string) {
  const [users, setUsers] = useState<LoginUser[]>();
  useEffect(() => {
    if (!serverUrl) return;
    const controller = new AbortController();
    const { signal } = controller;
    void getPublicLoginUsers(serverUrl, signal)
      .catch(() => []) // An unavailable directory must never block manual sign-in.
      .then((list) => {
        if (!signal.aborted) setUsers(list);
      });
    return () => controller.abort();
  }, [serverUrl]);
  return serverUrl ? users : [];
}

export function LoginFields(props: Props) {
  return <ServerFields key={props.serverUrl} {...props} />;
}

function ServerFields({
  serverUrl,
  credentials,
  setCredentials,
  usernameProps,
  passwordProps,
  gap,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const users = useLoginUsers(serverUrl);
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<ViewInstance>(null);
  const password = useRef<TextInputInstance>(null);
  const typography = useScaledTVTypography();
  const tv = Platform.isTV;
  const Field = tv ? TVInput : Input;
  const open = expanded && !disabled;
  const { username } = credentials;

  useEffect(() => {
    if (!open) return;
    if (tv) enableTVMenuKeyInterception();
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        setExpanded(false);
        if (tv) requestTVFocus(trigger.current);
        return true;
      },
    );
    return () => subscription.remove();
  }, [open, tv]);

  const select = (user: LoginUser) => {
    setCredentials((prev) => ({
      username: user.name,
      password: prev.username === user.name ? prev.password : "",
    }));
    setExpanded(false);
    if (tv) requestTVFocus(trigger.current);
    else if (user.hasPassword) password.current?.focus();
  };

  const fieldProps = (key: keyof Credentials) => ({
    value: credentials[key],
    autoCapitalize: "none" as const,
    autoCorrect: false,
    textContentType: key,
    editable: !disabled,
    ...(tv ? { disabled } : { onFocus: () => setExpanded(false) }),
    onChangeText: (text: string) => {
      setExpanded(false);
      setCredentials((prev) => ({ ...prev, [key]: text }));
    },
    // Some password managers only deliver the final value on end editing.
    onEndEditing: (event: { nativeEvent: { text: string } }) => {
      const text = event.nativeEvent.text;
      if (text && text !== credentials[key]) {
        setCredentials((prev) => ({ ...prev, [key]: text }));
      }
    },
  });

  const rows =
    open &&
    users?.map((user, index) => {
      const selected = user.name === username;
      return (
        <Pressable
          key={user.name}
          accessibilityRole='button'
          accessibilityLabel={user.name}
          accessibilityState={{ selected }}
          hasTVPreferredFocus={tv && index === 0}
          onPress={() => select(user)}
          style={({ pressed, focused }) => [
            styles.row,
            tv && { minHeight: scaleSize(68) },
            selected && styles.selected,
            focused && styles.focused,
            pressed && styles.pressed,
          ]}
        >
          <View
            style={[
              styles.initial,
              tv && styles.tvInitial,
              selected && styles.selectedInitial,
            ]}
          >
            <Text
              style={[
                styles.letter,
                tv && { fontSize: typography.callout },
                selected && styles.selectedLetter,
              ]}
            >
              {Array.from(user.name)[0].toUpperCase()}
            </Text>
          </View>
          <Text
            style={[styles.name, tv && { fontSize: typography.heading }]}
            numberOfLines={1}
          >
            {user.name}
          </Text>
          {selected && (
            <Ionicons name='checkmark' size={20} color={HillsTheme.accent} />
          )}
        </Pressable>
      );
    });

  return (
    <View style={{ gap }}>
      <View style={{ gap: 6 }}>
        <View style={[styles.field, tv ? styles.tvField : styles.phoneField]}>
          <View style={styles.editable}>
            <Field
              testID='login-username'
              {...fieldProps("username")}
              {...usernameProps}
              placeholder={t("login.username_placeholder")}
              returnKeyType='next'
              onSubmitEditing={tv ? undefined : () => password.current?.focus()}
            />
          </View>
          {!users ? (
            <ActivityIndicator
              style={styles.accessory}
              color={HillsTheme.textSecondary}
            />
          ) : users.length > 0 ? (
            <Pressable
              ref={trigger}
              testID='login-user-picker'
              accessibilityRole='button'
              accessibilityLabel={t("login.select_user")}
              accessibilityState={{ expanded: open, disabled }}
              disabled={disabled}
              onPress={() => {
                Keyboard.dismiss();
                setExpanded(!open);
              }}
              style={({ pressed, focused }) => [
                styles.accessory,
                tv && styles.tvAccessory,
                focused && styles.focused,
                pressed && styles.pressed,
              ]}
            >
              <View style={!tv && styles.divider}>
                <Ionicons
                  name={open ? "chevron-up" : "chevron-down"}
                  size={tv ? typography.heading : 20}
                  color={open ? HillsTheme.accent : HillsTheme.textSecondary}
                />
              </View>
            </Pressable>
          ) : null}
        </View>
        {open && (
          <View style={styles.menu}>
            {tv ? (
              rows
            ) : (
              <ScrollView
                nestedScrollEnabled
                keyboardShouldPersistTaps='handled'
                style={styles.scroll}
              >
                {rows}
              </ScrollView>
            )}
          </View>
        )}
      </View>
      <Field
        testID='login-password'
        {...fieldProps("password")}
        {...passwordProps}
        {...(!tv && { inputRef: password })}
        placeholder={t("login.password_placeholder")}
        secureTextEntry
        returnKeyType='done'
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: "row", alignItems: "center" },
  editable: { flex: 1 },
  phoneField: { backgroundColor: "#171717", borderRadius: 12 },
  tvField: { gap: 12 },
  accessory: {
    alignSelf: "stretch",
    width: 50,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  tvAccessory: {
    backgroundColor: HillsTheme.surfaceSubtle,
    width: scaleSize(72),
  },
  divider: {
    width: "100%",
    alignItems: "center",
    borderStartWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.accentBorder,
  },
  menu: {
    padding: 4,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
    backgroundColor: HillsTheme.surfaceElevated,
  },
  scroll: { maxHeight: 216 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 50,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  selected: { backgroundColor: HillsTheme.surfaceSubtle },
  focused: {
    backgroundColor: HillsTheme.accentBorder,
    borderWidth: 2,
    borderColor: HillsTheme.accent,
  },
  pressed: {
    backgroundColor: HillsTheme.accentSoft,
    transform: [{ scale: 0.98 }],
  },
  initial: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: HillsTheme.accentSoft,
  },
  tvInitial: {
    width: scaleSize(48),
    height: scaleSize(48),
    borderRadius: scaleSize(24),
  },
  selectedInitial: { backgroundColor: HillsTheme.accent },
  letter: { fontSize: 14, fontWeight: "600", color: HillsTheme.textPrimary },
  selectedLetter: { color: HillsTheme.accentForeground },
  name: {
    flex: 1,
    fontSize: 16,
    fontWeight: "500",
    color: HillsTheme.textPrimary,
  },
});
