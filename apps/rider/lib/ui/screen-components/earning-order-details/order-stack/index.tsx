// Interfaces
import { useApptheme } from "@/lib/context/global/theme.context";
import { IRiderEarningsOrderProps } from "@/lib/utils/interfaces/rider-earnings.interface";
import { useTranslation } from "react-i18next";

// Core
import { Text, View } from "react-native";
import { useCurrencySymbol } from "@/lib/hooks/useCurrencySymbol";
import { font } from "@/lib/utils/constants/typography";

export default function OrderStack({
  orderId,
  amount,
  isLast,
}: IRiderEarningsOrderProps) {
  // Hooks
  const { appTheme } = useApptheme();
  const { t } = useTranslation();
  const currency = useCurrencySymbol();
  return (
    <View
      className="flex flex-row items-center justify-between p-4"
      style={{
        borderTopWidth: 2,
        borderTopColor: appTheme.borderLineColor,
        backgroundColor: appTheme.white,
        marginBottom: isLast ? 100 : 0,
      }}
    >
      <View className="gap-1.5">
        <Text style={{ color: appTheme.fontMainColor, fontFamily: font("title"), fontSize: 16 }}>
          {t("Order ID")}
          {orderId.slice(0, orderId.length - orderId.length / 2)}
        </Text>
        <Text
          style={{
            color: appTheme.fontSecondColor,
            fontFamily: font("button"),
            fontSize: 11,
          }}
        >
          {t("Payment")}
        </Text>
      </View>
      <View className="gap-1.5 items-end">
        <View className="px-2.5 py-1" style={{ backgroundColor: appTheme.themeBackground }}>
          <Text
            style={{
              color: appTheme.fontMainColor,
              fontFamily: font("hero"),
              fontSize: 11,
            }}
          >
            {t("Completed")}
          </Text>
        </View>
        <Text style={{ color: appTheme.primary, fontFamily: font("title"), fontSize: 17 }}>
          {currency} {amount}
        </Text>
      </View>
    </View>
  );
}
