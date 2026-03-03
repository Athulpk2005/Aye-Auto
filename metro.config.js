const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Configure resolver to prioritize react-native for web
config.resolver.resolverMainFields = ['react-native', 'browser', 'main'];

// Get the original resolveRequest
let originalResolveRequest;
try {
  originalResolveRequest = config.resolver.resolveRequest;
} catch (e) {
  originalResolveRequest = null;
}

// Create a custom resolver for web platform
config.resolver.resolveRequest = function(context, moduleName, platform) {
  // For web platform, intercept react-native and react-native-maps imports
  if (platform === 'web') {
    // Handle main react-native module
    if (moduleName === 'react-native') {
      return {
        filePath: path.resolve(__dirname, 'react-native-web-shim.js'),
        type: 'sourceFile',
      };
    }
    
    // Handle react-native-maps module
    if (moduleName === 'react-native-maps') {
      return {
        filePath: path.resolve(__dirname, 'react-native-maps-web-shim.js'),
        type: 'sourceFile',
      };
    }
  }
  
  // Call original resolver if available
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  
  return context.resolveRequest(context, moduleName, platform);
};

// Configure sourceExts to include jsx and tsx
config.resolver.sourceExts = config.resolver.sourceExts || ['js', 'jsx', 'ts', 'tsx', 'json'];

module.exports = config;
