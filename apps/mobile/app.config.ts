import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Nestmate',
  slug: 'nestmate',
  scheme: 'nestmate',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'com.nestmate.app',
    supportsTablet: false,
    infoPlist: {
      NSPhotoLibraryUsageDescription: 'Choose photos of yourself and your room for your profile.',
      NSCameraUsageDescription: 'Take photos for your profile.',
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.nestmate.app',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#2E5B4F' },
    allowBackup: false, // keep session tokens out of cloud backups
    permissions: [],
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.ACCESS_FINE_LOCATION'],
  },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 180, backgroundColor: '#F5EFE6' }],
    'expo-secure-store',
    ['expo-notifications', { color: '#2E5B4F' }],
    ['expo-image-picker', { photosPermission: 'Choose photos of yourself and your room for your profile.' }],
  ],
  experiments: { typedRoutes: false },
  extra: {
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
};

export default config;
