// Web shim for react-native-maps
import { View, Text, StyleSheet, Platform } from 'react-native';

// Create a mock MapView component for web
const MapView = (props) => {
  // Return a placeholder view for web
  return (
    <View style={[styles.mapPlaceholder, props.style]}>
      <Text style={styles.mapText}>
        {Platform.OS === 'web' ? 'Map view is not available on web' : 'Loading map...'}
      </Text>
      {props.children}
    </View>
  );
};

const Marker = (props) => {
  return props.children || null;
};

// Export constants that might be used
const PROVIDER_GOOGLE = 'google';
const PROVIDER_DEFAULT = 'default';

const styles = StyleSheet.create({
  mapPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#1a1a1a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapText: {
    color: '#888',
    fontSize: 14,
  },
});

export { MapView, Marker, PROVIDER_GOOGLE, PROVIDER_DEFAULT };
export default { MapView, Marker, PROVIDER_GOOGLE, PROVIDER_DEFAULT };
