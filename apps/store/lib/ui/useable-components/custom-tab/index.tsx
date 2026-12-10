import { Text, TouchableOpacity, View } from "react-native";

import { useApptheme } from "@/lib/context/theme.context";
import { ICustomTabProps } from "@/lib/utils/interfaces";
import { useTranslation } from "react-i18next";
import { font } from "@/lib/utils/constants/typography";

const CustomTab = ({
  options,
  selectedTab,
  setSelectedTab,
  deliveryCount,
  pickupCount,
}: ICustomTabProps) => {
  // Hooks
  const { appTheme } = useApptheme();
  const { t } = useTranslation();

  return (
    <View
      className="sticky top-0 z-10 w-full px-4 pt-3 pb-1"
      style={{ backgroundColor: appTheme.themeBackground }}
    >
      <View className="h-[48px] w-full flex-row" style={{ gap: 12 }}>
        {options.map((option) => {
          const isActive = selectedTab === option;
          const count =
            option === "Delivery Orders" ? deliveryCount : pickupCount;
          return (
            <TouchableOpacity
              key={String(option)}
              onPress={() => setSelectedTab(option)}
              className="flex-1 items-center justify-center"
              style={{
                position: "relative",
                backgroundColor: isActive ? appTheme.primary : appTheme.white,
                borderWidth: 1, borderRadius: 10,
                borderColor: isActive ? appTheme.primary : appTheme.horizontalLine,
              }}
            >
              <Text
                style={{
                  color: isActive ? appTheme.white : "#6B655C",
                  fontFamily: font("title"),
                  fontSize: 15,
                }}
              >
                {t(option)}
              </Text>
              <View
                style={{
                  position: "absolute",
                  top: -9,
                  left: -9,
                  width: 24,
                  height: 24,
                  backgroundColor: appTheme.carnelian,
                  borderRadius: 12,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    color: appTheme.white,
                    fontFamily: font("button"),
                    fontSize: 12,
                  }}
                >
                  {count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

export default CustomTab;
