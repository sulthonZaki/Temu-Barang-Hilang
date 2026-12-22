const base = (
  process.env.EXPO_PUBLIC_API_URL || ''
).replace(/\/$/, '');

export async function api(path, token, body) {
  if (!base) {
    throw new Error(
      'Isi EXPO_PUBLIC_API_URL pada .env lalu restart Expo.'
    );
  }

  const controller =
    new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    12000
  );

  try {
    const response = await fetch(
      base + path,
      {
        method:
          body === undefined
            ? 'GET'
            : 'POST',

        headers: {
          Authorization:
            'Bearer ' + token,

          ...(body === undefined
            ? {}
            : {
                'Content-Type':
                  'application/json',
              }),
        },

        body:
          body === undefined
            ? undefined
            : JSON.stringify(body),

        signal: controller.signal,
      }
    );

    const json =
      await response.json();

    if (!response.ok) {
      throw new Error(
        json.error ||
          'Permintaan gagal.'
      );
    }

    return json;
  } catch (error) {
    if (
      error.name === 'AbortError'
    ) {
      throw new Error(
        'Koneksi terlalu lama. Cek jaringan dan alamat server.'
      );
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
}