import {
  ActivityIndicator,
  type ActivityIndicatorProps,
  Platform,
} from "react-native";

interface Props extends ActivityIndicatorProps {}

export const Loader: React.FC<Props> = ({ ...props }) => {
  return (
    <ActivityIndicator
      // Unified crisp white spinner matching the Hills white accent theme.
      size={Platform.isTV ? "large" : "small"}
      color='white'
      {...props}
    />
  );
};
