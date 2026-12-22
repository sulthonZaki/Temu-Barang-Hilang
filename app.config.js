const fs = require('node:fs');

const firebaseFile = './google-services.json';
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
const lanBuild = process.env.TEMU_LAN_BUILD === '1';

module.exports = ({ config }) => ({
  ...config,
  name: 'Temu Barang Kampus',
  slug: 'temu-barang-kampus',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'temubarangkampus',

  android: {
    ...config.android,
    package: 'id.ac.unimus.temubarang.lab',
    ...(fs.existsSync(firebaseFile)
      ? { googleServicesFile: firebaseFile }
      : {}),
    permissions: ['android.permission.SCHEDULE_EXACT_ALARM'],
  },

  plugins: [
    ['expo-camera', { recordAudioAndroid: false }],
    ['expo-notifications', { defaultChannel: 'klaim' }],
    [
      'expo-build-properties',
      {
        android: { usesCleartextTraffic: lanBuild },
      },
    ],
  ],

  extra: {
    ...config.extra,
    eas: {
      ...config.extra?.eas,
      ...(projectId ? { projectId } : {}),
    },
  },
});