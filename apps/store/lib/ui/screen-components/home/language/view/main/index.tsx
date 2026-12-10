// Components
import {
  CustomContinueButton,
  CustomRadioButton,
} from "@/lib/ui/useable-components";

// Constants
import { LANGUAGES } from "@/lib/utils/constants";

// React Native Async Storage
import AsyncStorage from "@react-native-async-storage/async-storage";

// I18n
import { changeLanguage } from "i18next";
import { syncLayoutDirection } from "@/lib/utils/rtl";

// Hooks
import { useApptheme } from "@/lib/context/theme.context";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";

// Core
import { AuthContext } from "@/lib/context/global/auth.context";
import { Image, Text, View } from "react-native";
import { font } from "@/lib/utils/constants/typography";

export default function LanguageMain() {
  const [isChangingLang, setIsChangingLang] = useState(false);

  // Hooks
  const { appTheme } = useApptheme();
  const { t } = useTranslation();
  const { isSelected, setIsSelected } = useContext(AuthContext);

  // Handlers
  const handleLanguageSelection = async (selectedLanguage: string) => {
    setIsSelected(selectedLanguage);
    await AsyncStorage.setItem("lang", selectedLanguage);
  };

  const handleSubmission = async () => {
    try {
      setIsChangingLang(true);
      await AsyncStorage.setItem("lang", isSelected);
      await changeLanguage(isSelected);
      setIsChangingLang(false);
      // Switching to/from Arabic flips the layout direction (app restarts).
      await syncLayoutDirection(isSelected, { force: true });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <View
      className="h-[85%] w-[90%] items-center justify-between mx-auto p-4"
      style={{ backgroundColor: appTheme.screenBackground }}
    >
      {LANGUAGES.map((lng, index) => {
        return (
          <View
            key={`lng-${index}`}
            className="w-full mx-auto flex flex-row items-center justify-between h-12"
            style={{
              backgroundColor: appTheme.white,
              borderBottomWidth: 2,
              borderBottomColor: appTheme.horizontalLine,
            }}
          >
            <View className="flex flex-row gap-3 items-center justify-center px-3">
              <View className="overflow-hidden items-center justify-start w-8 h-6">
                <Image
                  source={lng.icon}
                  width={100}
                  height={100}
                  className="max-w-8 max-h-8"
                />
              </View>
              <Text
                style={{
                  color: appTheme.fontMainColor,
                  fontFamily: font("button"),
                  fontSize: 15,
                }}
              >
                {lng.value}
              </Text>
            </View>
            <View>
              <CustomRadioButton
                label={lng.code}
                isSelected={lng.code === isSelected}
                showLabel={false}
                onPress={() => handleLanguageSelection(lng.code)}
              />
            </View>
          </View>
        );
      })}
      <View>
        <CustomContinueButton
          title={isChangingLang ? t("Please wait") : t("Update Language")}
          onPress={() => handleSubmission()}
        />
      </View>
    </View>
  );
}
