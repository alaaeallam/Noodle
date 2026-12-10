// Expo
import { useApptheme } from "@/lib/context/global/theme.context";
import { Stack } from "expo-router";

// Hooks
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { font } from "@/lib/utils/constants/typography";

export default function ProfileLayout() {
  // Hooks
  const { t } = useTranslation();
  const { appTheme } = useApptheme();

  return (
    <View style={{ flex: 1, backgroundColor: appTheme.screenBackground }}>
      <Stack screenOptions={{ headerShown: false, headerShadowVisible: false }}>
        <Stack.Screen
          name="index"
          options={{
            headerShown: true,
            headerTitleAlign: "center",
            headerTitle: t("Profile"),
            headerTitleStyle: {
              color: appTheme.white,
              fontFamily: font("title"),
              fontSize: 20,
            },
            headerStyle: { backgroundColor: appTheme.headerBackground },
          }}
        />
      </Stack>
    </View>
  );
}
