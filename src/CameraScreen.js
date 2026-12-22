import { useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import {
  CameraView,
  useCameraPermissions,
} from 'expo-camera';

import { Button, styles } from './ui';

export default function CameraScreen({
  onBack,
  onPhoto,
}) {
  const [permission, requestPermission] =
    useCameraPermissions();

  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const camera = useRef(null);
  const capturing = useRef(false);

  async function capture() {
    if (
      !ready ||
      !camera.current ||
      capturing.current
    ) {
      return;
    }

    capturing.current = true;
    setBusy(true);
    setError('');

    try {
      const result =
        await camera.current.takePictureAsync({
          quality: 0.35,
        });

      if (!result?.uri) {
        throw new Error(
          'Kamera tidak mengembalikan foto.'
        );
      }

      setPhoto(result.uri);
    } catch (err) {
      setError(err.message);
    } finally {
      capturing.current = false;
      setBusy(false);
    }
  }

  if (!permission?.granted) {
    return (
      <View style={styles.body}>
        <Text style={styles.text}>
          Kamera perlu izin untuk memotret barang.
        </Text>

        {!!error && (
          <Text style={styles.text}>
            {error}
          </Text>
        )}

        <Button
          title="Izinkan kamera"
          disabled={!permission?.canAskAgain}
          onPress={() =>
            requestPermission().catch(
              (err) => setError(err.message)
            )
          }
        />

        <Button
          title="Kembali ke formulir"
          onPress={onBack}
          secondary
        />
      </View>
    );
  }

  return (
    <View style={styles.camera}>
      {photo ? (
        <Image
          style={[
            styles.photo,
            { flex: 1 },
          ]}
          source={{ uri: photo }}
        />
      ) : (
        <CameraView
          ref={camera}
          style={styles.camera}
          facing="back"
          onCameraReady={() =>
            setReady(true)
          }
          onMountError={(event) =>
            setError(event.message)
          }
        />
      )}

      <View
        style={[
          styles.body,
          { paddingTop: 10 },
        ]}
      >
        {!!error && (
          <Text style={styles.text}>
            {error}
          </Text>
        )}

        {photo ? (
          <>
            <Button
              title="Pakai foto"
              onPress={() =>
                onPhoto(photo)
              }
            />

            <Button
              title="Ambil ulang"
              secondary
              onPress={() => {
                setReady(false);
                setPhoto('');
              }}
            />
          </>
        ) : (
          <Button
            title="Ambil foto"
            disabled={!ready || busy}
            onPress={capture}
          />
        )}

        <Button
          title="Kembali ke formulir"
          onPress={onBack}
          disabled={busy}
          secondary
        />
      </View>
    </View>
  );
}