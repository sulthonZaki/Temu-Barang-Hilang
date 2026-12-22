import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as N from 'expo-notifications';

export const channels = {
  draft: 'pengingat',
  claim: 'klaim',
};

N.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensurePermission() {
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync(
      channels.draft,
      {
        name: 'Pengingat draf',
        importance:
          N.AndroidImportance.HIGH,
      }
    );

    await N.setNotificationChannelAsync(
      channels.claim,
      {
        name: 'Perubahan klaim',
        importance:
          N.AndroidImportance.DEFAULT,
      }
    );
  }

  let permission =
    await N.getPermissionsAsync();

  if (
    !permission.granted &&
    permission.canAskAgain
  ) {
    permission =
      await N.requestPermissionsAsync();
  }

  if (!permission.granted) {
    throw new Error(
      'Izin notifikasi belum diberikan. Periksa pengaturan HP.'
    );
  }
}

function reminderId(draftId) {
  return 'draft:' + draftId;
}

export function cancelReminder(draftId) {
  return N.cancelScheduledNotificationAsync(
    reminderId(draftId)
  );
}

export async function remind(
  draft,
  seconds
) {
  await ensurePermission();

  await cancelReminder(draft.id);

  await N.scheduleNotificationAsync({
    identifier: reminderId(draft.id),

    content: {
      title: 'Lengkapi laporan temuan',
      body:
        'Ketuk untuk membuka draf yang disimpan.',
      data: {
        kind: 'draft',
        id: draft.id,
      },
    },

    trigger: {
      type:
        N.SchedulableTriggerInputTypes
          .TIME_INTERVAL,
      seconds,
      channelId: channels.draft,
    },
  });
}

// Dipakai nanti pada tahap lanjutan
// ketika aplikasi memakai server dan push.
export async function registerPush() {
  if (
    Constants.executionEnvironment ===
    'storeClient'
  ) {
    throw new Error(
      'Gunakan APK development build untuk menguji push.'
    );
  }

  await ensurePermission();

  const projectId =
    Constants.expoConfig?.extra?.eas
      ?.projectId ||
    Constants.easConfig?.projectId;

  if (!projectId) {
    throw new Error(
      'Project ID EAS belum diatur.'
    );
  }

  return (
    await N.getExpoPushTokenAsync({
      projectId,
    })
  ).data;
}