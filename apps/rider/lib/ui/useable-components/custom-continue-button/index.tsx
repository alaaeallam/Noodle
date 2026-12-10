import { useApptheme } from "@/lib/context/global/theme.context";
import { Text, TouchableOpacity } from "react-native";
import { TouchableOpacityProps } from "react-native-gesture-handler";
import { font } from "@/lib/utils/constants/typography";

export default function CustomContinueButton({
  title,
  style,
  ...props
}: { title: string } & TouchableOpacityProps) {
  // Hooks
  const { appTheme } = useApptheme();
  return (
    <TouchableOpacity
      {...props}
      className={`h-[52px] w-full items-center justify-center my-auto mt-8 rounded-md ${props.className}`}
      style={[
        { backgroundColor: appTheme.primary },
        props.disabled ? { opacity: 0.5 } : null,
        style,
      ]}
    >
      <Text
        style={{
          color: appTheme.white,
          fontFamily: font("title"),
          fontSize: 19,
        }}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}
