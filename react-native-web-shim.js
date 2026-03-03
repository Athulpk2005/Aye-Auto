// Shim for react-native-web to fix codegenNativeComponent missing export
import * as RNWeb from 'react-native-web';

// Create a proper codegenNativeComponent function
// This is needed for Expo Router and some native components
const codegenNativeComponent = function(name) {
  // Return a simple component wrapper for web
  return function(props) {
    return RNWeb.View(props);
  };
};

// Also export as default property for compatibility
codegenNativeComponent.default = codegenNativeComponent;

// Named export - this is critical for the fix
export { codegenNativeComponent };
export const _reactNativeWebDistIndex = { codegenNativeComponent };

// Re-export everything from react-native-web
export const ActivityIndicator = RNWeb.ActivityIndicator;
export const Alert = RNWeb.Alert;
export const Animated = RNWeb.Animated;
export const Appearance = RNWeb.Appearance;
export const AppRegistry = RNWeb.AppRegistry;
export const AppState = RNWeb.AppState;
export const BackHandler = RNWeb.BackHandler;
export const Button = RNWeb.Button;
export const CheckBox = RNWeb.CheckBox;
export const Clipboard = RNWeb.Clipboard;
export const Dimensions = RNWeb.Dimensions;
export const Easing = RNWeb.Easing;
export const FlatList = RNWeb.FlatList;
export const I18nManager = RNWeb.I18nManager;
export const Image = RNWeb.Image;
export const ImageBackground = RNWeb.ImageBackground;
export const InteractionManager = RNWeb.InteractionManager;
export const Keyboard = RNWeb.Keyboard;
export const KeyboardAvoidingView = RNWeb.KeyboardAvoidingView;
export const LayoutAnimation = RNWeb.LayoutAnimation;
export const Linking = RNWeb.Linking;
export const Modal = RNWeb.Modal;
export const NativeEventEmitter = RNWeb.NativeEventEmitter;
export const NativeModules = RNWeb.NativeModules;
export const PanResponder = RNWeb.PanResponder;
export const Picker = RNWeb.Picker;
export const PixelRatio = RNWeb.PixelRatio;
export const Platform = RNWeb.Platform;
export const Pressable = RNWeb.Pressable;
export const ProgressBar = RNWeb.ProgressBar;
export const RefreshControl = RNWeb.RefreshControl;
export const SafeAreaView = RNWeb.SafeAreaView;
export const ScrollView = RNWeb.ScrollView;
export const SectionList = RNWeb.SectionList;
export const Share = RNWeb.Share;
export const StatusBar = RNWeb.StatusBar;
export const StyleSheet = RNWeb.StyleSheet;
export const Switch = RNWeb.Switch;
export const Text = RNWeb.Text;
export const TextInput = RNWeb.TextInput;
export const Touchable = RNWeb.Touchable;
export const TouchableHighlight = RNWeb.TouchableHighlight;
export const TouchableNativeFeedback = RNWeb.TouchableNativeFeedback;
export const TouchableOpacity = RNWeb.TouchableOpacity;
export const TouchableWithoutFeedback = RNWeb.TouchableWithoutFeedback;
export const UIManager = RNWeb.UIManager;
export const useColorScheme = RNWeb.useColorScheme;
export const useLocaleContext = RNWeb.useLocaleContext;
export const useWindowDimensions = RNWeb.useWindowDimensions;
export const Vibration = RNWeb.Vibration;
export const View = RNWeb.View;
export const VirtualizedList = RNWeb.VirtualizedList;
export const YellowBox = RNWeb.YellowBox;
export const LogBox = RNWeb.LogBox;
export const unstable_createElement = RNWeb.unstable_createElement;
export const findNodeHandle = RNWeb.findNodeHandle;
export const processColor = RNWeb.processColor;
export const render = RNWeb.render;
export const unmountComponentAtNode = RNWeb.unmountComponentAtNode;
export const DeviceEventEmitter = RNWeb.DeviceEventEmitter;

// Create a default export that includes all exports plus codegenNativeComponent
const defaultExport = Object.assign({}, RNWeb, {
  codegenNativeComponent,
  _reactNativeWebDistIndex: { codegenNativeComponent },
});

export default defaultExport;
