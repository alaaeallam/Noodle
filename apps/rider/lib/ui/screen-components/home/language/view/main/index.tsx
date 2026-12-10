// Constants
import { useApptheme } from "@/lib/context/global/theme.context";
import {
  CustomContinueButton,
  CustomRadioButton,
} from "@/lib/ui/useable-components";
import { LANGUAGES } from "@/lib/utils/constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { changeLanguage } from "i18next";
import { syncLayoutDirection } from "@/lib/utils/rtl";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

// Core
import { Image, Text, View } from "react-native";
import { font } from "@/lib/utils/constants/typography";

export default function LanguageMain() {
  // States
  const [isSelected, setIsSelected] = useState("");
  const [isChangingLang, setIsChangingLang] = useState(false);

  // Hooks
  const { appTheme } = useApptheme();
  const { t } = useTranslation();

  // Handlers
  const handleLanguageSelection = async (selectedLanguage: string) => {
    setIsSelected(selectedLanguage);
    await AsyncStorage.setItem("lang", selectedLanguage);
  };
  const handleSetCurrentLanguage = async () => {
    try {
      const lng = await AsyncStorage.getItem("lang");
      console.log("🚀 ~ handleSetCurrentLanguage ~ lng:", lng);
      // if (lng) {
      //   changeLanguage(lng);
      //   changeLanguage(isSelected);
      // }
      if (lng) {
        setIsSelected(lng);
      }
    } catch (error) {
      console.log({ error });
    }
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
      console.log(e);
    }
  };

  // UseEffects
  useEffect(() => {
    handleSetCurrentLanguage();
  }, [isSelected]);
  return (
    <View
      className="w-[90%] items-center justify-between mx-auto p-4"
      style={{ backgroundColor: appTheme.screenBackground }}
    >
      {LANGUAGES.map((lng, index) => {
        return (
          <View
            key={`lng-${index}`}
            className="w-full mx-auto flex flex-row items-center justify-between px-3 h-14"
            style={{
              backgroundColor: appTheme.white,
              borderBottomWidth: 2,
              borderBottomColor: appTheme.borderLineColor,
            }}
          >
            <View className="flex flex-row gap-3 items-center justify-center">
              <View className="overflow-hidden items-center justify-start w-8 h-6">
                <Image
                  source={lng.icon}
                  width={100}
                  height={100}
                  className="max-w-8 max-h-8"
                />
              </View>
              <Text
                style={{ color: appTheme.fontMainColor, fontFamily: font("button"), fontSize: 15 }}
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
      <View className="w-full">
        <CustomContinueButton
          title={isChangingLang ? t("Please wait") : t("Update Language")}
          onPress={() => handleSubmission()}
        />
      </View>
    </View>
  );
}
