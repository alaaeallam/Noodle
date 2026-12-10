// Contexts
import { useApptheme } from "@/lib/context/global/theme.context";
import { flipInRTL } from "@/lib/utils/rtl";
import { useUserContext } from "@/lib/context/global/user.context";

// Interfaces
import { IEarningBottomProps } from "@/lib/utils/interfaces/earning.interface";

// Icons
import { Ionicons } from "@expo/vector-icons";

// Expo
import { router } from "expo-router";
import { useTranslation } from "react-i18next";

// Core
import { Text, TouchableOpacity, View } from "react-native";

// React Native Modal
import ReactNativeModal from "react-native-modal";
import { useCurrencySymbol } from "@/lib/hooks/useCurrencySymbol";
import { font } from "@/lib/utils/constants/typography";

export default function EarningBottomBar({
  totalEarnings,
  totalDeliveries,
  totalTips,
  modalVisible,
  setModalVisible,
}: IEarningBottomProps) {
  // Hooks
  const { appTheme } = useApptheme();
  const { t } = useTranslation();
  const currency = useCurrencySymbol();

  // Contexts
  const { setRiderOrderEarnings } = useUserContext();
  return (
    <ReactNativeModal
      animationIn={"slideInUp"}
      animationOut={"slideOutDown"}
      isVisible={modalVisible.bool}
      onBackdropPress={() => {
        setModalVisible({
          bool: false,
          _id: "",
          date: "",
          earningsArray: [],
          totalEarningsSum: 0,
          totalTipsSum: 0,
          totalDeliveries: 0,
        });
      }}
      style={{
        maxHeight: 350,
        width: "100%",
        height: "100%",
        backgroundColor: appTheme.white,
        padding: 5,
        alignItems: "center",
        justifyContent: "flex-start",

        shadowColor: "#000",
        shadowOffset: {
          width: 0,
          height: 2,
        },
        marginLeft: 0,
        marginTop: "125%",
        shadowOpacity: 0.25,
        shadowRadius: 4,
      }}
    >
      <Text
        className="w-full py-5 text-center"
        style={{
          color: appTheme.fontMainColor,
          fontFamily: font("title"),
          fontSize: 20,
        }}
      >
        {t("Earnings")}
      </Text>
      <Ionicons
        name="close-circle-outline"
        size={25}
        className="absolute right-5 top-5 block"
        color={appTheme.iconColor}
        onPress={() => {
          setModalVisible({
            bool: false,
            _id: "",
            date: "",
            earningsArray: [],
            totalEarningsSum: 0,
            totalTipsSum: 0,
            totalDeliveries: 0,
          });
        }}
      />
      <View className="flex flex-col justify-between h-[65%] w-full">
        <View
          className="flex flex-row justify-between items-center p-5"
          style={{ borderTopWidth: 2, borderColor: appTheme.borderLineColor }}
        >
          <Text style={{ color: appTheme.fontMainColor, fontFamily: font("button"), fontSize: 15 }}>
            {t("Total Earnings")}
          </Text>
          <Text style={{ color: appTheme.fontMainColor, fontFamily: font("title"), fontSize: 18 }}>
            {currency} {totalEarnings}
          </Text>
        </View>
        <View
          className="flex flex-row justify-between items-center p-5"
          style={{ borderTopWidth: 2, borderColor: appTheme.borderLineColor }}
        >
          <Text style={{ color: appTheme.fontMainColor, fontFamily: font("button"), fontSize: 15 }}>
            {t("Tips")}
          </Text>
          <Text style={{ color: appTheme.primary, fontFamily: font("title"), fontSize: 18 }}>
            {currency} {totalTips}
          </Text>
        </View>
        <TouchableOpacity
          className="flex flex-row justify-between items-center p-5"
          style={{ borderTopWidth: 2, borderColor: appTheme.borderLineColor }}
          onPress={() => {
            router.push({
              pathname: "/(tabs)/earnings/(routes)/earnings-order-details",
            });
            setRiderOrderEarnings(modalVisible.earningsArray);
            setModalVisible({
              bool: false,
              _id: "",
              date: "",
              earningsArray: [],
              totalEarningsSum: 0,
              totalTipsSum: 0,
              totalDeliveries: 0,
            });
          }}
        >
          <Text
            style={{
              color: appTheme.fontMainColor,
              fontFamily: font("button"),
              fontSize: 15,
            }}
          >
            {t("Deliveries")} ({totalDeliveries})
          </Text>
          <View className="flex-row items-center gap-2">
            <Text style={{ color: appTheme.primary, fontFamily: font("title"), fontSize: 18 }}>
              {currency} {totalEarnings - totalTips}
            </Text>
            <Ionicons name="arrow-forward" style={flipInRTL} size={20} color={appTheme.primary} />
          </View>
        </TouchableOpacity>
      </View>
    </ReactNativeModal>
  );
}
