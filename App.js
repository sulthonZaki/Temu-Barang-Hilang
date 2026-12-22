import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';

import CameraScreen from './src/CameraScreen';
import Online from './src/Online';
import {
  emptyDraft,
  preservePhoto,
  readDrafts,
  removePhoto,
  writeDrafts,
} from './src/drafts';
import { cancelReminder, remind } from './src/notifications';
import { Badge, Button, Field, palette, styles } from './src/ui';

export default function App() {
  return (
    <SafeAreaProvider>
      <CampusApp />
    </SafeAreaProvider>
  );
}

function CampusApp() {
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState('home');
  const [screen, setScreen] = useState('home');
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [intent, setIntent] = useState(null);
  const [claimLink, setClaimLink] = useState(null);

  const seen = useRef(new Set());
  const lock = useRef(false);

  useEffect(() => {
    readDrafts()
      .then((savedItems) => {
        setItems(savedItems);
        setLoaded(true);
      })
      .catch((error) => {
        setMessage('Penyimpanan tidak bisa dibuka: ' + error.message);
        setLoaded(true);
      });

    function receive(response) {
      const request = response?.notification?.request;
      const data = request?.content?.data;

      if (
        !request ||
        typeof data?.id !== 'string' ||
        !['draft', 'claim'].includes(data.kind)
      ) {
        return;
      }

      const key =
        request.identifier + ':' + response.notification.date;

      if (seen.current.has(key)) return;

      seen.current.add(key);
      setIntent(data);
    }

    const subscription =
      Notifications.addNotificationResponseReceivedListener(receive);

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) receive(response);
      })
      .catch(() => {});

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!loaded || !intent || working) return;

    setIntent(null);

    if (intent.kind === 'draft') {
      const found = items.find((item) => item.id === intent.id);

      setTab('drafts');
      setForm(found ? { ...found } : null);
      setScreen(found ? 'detail' : 'missing');
      setMessage('');
    } else {
      setClaimLink(intent);
      setTab('service');
      setScreen('online');
      setMessage('');
    }
  }, [intent, items, loaded, working]);

  async function action(task) {
    if (lock.current) return;

    lock.current = true;
    setWorking(true);
    setMessage('');

    try {
      await task();
    } catch (error) {
      setMessage(error?.message || 'Terjadi kesalahan. Coba lagi.');
    } finally {
      lock.current = false;
      setWorking(false);
    }
  }

  function navigate(nextTab) {
    if (working) return;

    setMessage('');
    setTab(nextTab);

    if (nextTab === 'home') setScreen('home');
    if (nextTab === 'drafts') setScreen('list');
    if (nextTab === 'service') setScreen('online');
  }

  function open(draft) {
    setForm({ ...draft });
    setTab('drafts');
    setScreen('form');
    setMessage('');
  }

  function save() {
    if (!form) return;

    action(async () => {
      if (!form.title.trim() || !form.place.trim()) {
        throw new Error('Isi nama barang dan lokasi penemuan.');
      }

      const old = items.find((item) => item.id === form.id);
      const copied =
        form.photoUri && form.photoUri !== old?.photoUri;

      const uri = copied
        ? preservePhoto(form.photoUri)
        : form.photoUri;

      const draft = {
        ...form,
        title: form.title.trim(),
        place: form.place.trim(),
        note: form.note?.trim() || '',
        photoUri: uri,
        updatedAt: new Date().toISOString(),
      };

      const next = [
        draft,
        ...items.filter((item) => item.id !== draft.id),
      ];

      try {
        await writeDrafts(next);
      } catch (error) {
        if (copied) removePhoto(uri);
        throw error;
      }

      if (copied) removePhoto(old?.photoUri);

      setItems(next);
      setForm(draft);
      setMessage('Draf berhasil disimpan di perangkat ini.');
    });
  }

  function deleteDraft(draft) {
    Alert.alert(
      'Hapus draf?',
      `Draf "${draft.title}" akan dihapus dari perangkat ini.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () =>
            action(async () => {
              await cancelReminder(draft.id);

              const next = items.filter(
                (item) => item.id !== draft.id,
              );

              await writeDrafts(next);
              removePhoto(draft.photoUri);

              setItems(next);
              setForm(null);
              setTab('drafts');
              setScreen('list');
              setMessage('Draf telah dihapus.');
            }),
        },
      ],
    );
  }

  const saved = items.find((item) => item.id === form?.id);

  function schedule(seconds) {
    if (!saved) return;

    action(async () => {
      await remind(saved, seconds);
      setMessage(
        seconds === 15
          ? 'Pengingat dijadwalkan dalam 15 detik.'
          : 'Pengingat dijadwalkan dalam 1 jam.',
      );
    });
  }

  const isCamera = screen === 'camera';
  const showOnline = tab === 'service' && !isCamera;

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar
        barStyle={isCamera ? 'light-content' : 'dark-content'}
        backgroundColor={isCamera ? '#172B2A' : palette.paper}
      />

      {isCamera ? (
        <CameraScreen
          onBack={() => setScreen('form')}
          onPhoto={(photoUri) => {
            setForm((current) => ({
              ...current,
              photoUri,
            }));
            setScreen('form');
          }}
        />
      ) : (
        <>
          <View style={page.header}>
            {screen === 'form' || screen === 'detail' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Kembali ke daftar draf"
                onPress={() => setScreen('list')}
                style={page.backButton}
              >
                <Text style={page.backArrow}>‹</Text>
              </Pressable>
            ) : (
              <View style={page.brandMark}>
                <Text style={page.brandSymbol}>✦</Text>
              </View>
            )}

            <View style={{ flex: 1 }}>
              <Text style={page.headerEyebrow}>
                LAYANAN WARGA KAMPUS
              </Text>
              <Text style={page.headerTitle}>
                {screen === 'form'
                  ? 'Barang temuan'
                  : screen === 'detail'
                    ? 'Detail draf'
                    : tab === 'drafts'
                      ? 'Draf saya'
                      : tab === 'service'
                        ? 'Layanan bersama'
                        : 'Temu Barang Kampus'}
              </Text>
            </View>
          </View>

          {!!message && (
            <View style={page.message}>
              <Text
                accessibilityLiveRegion="polite"
                style={page.messageText}
              >
                {message}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup pesan"
                onPress={() => setMessage('')}
              >
                <Text style={page.messageClose}>×</Text>
              </Pressable>
            </View>
          )}

          <View
            style={[
              page.content,
              { display: showOnline ? 'none' : 'flex' },
            ]}
          >
            <ScrollView
              contentContainerStyle={page.scrollBody}
              keyboardShouldPersistTaps="handled"
            >
              {screen === 'home' && (
                <HomeScreen
                  count={items.length}
                  onCreate={() => open(emptyDraft())}
                  onDrafts={() => navigate('drafts')}
                  onService={() => navigate('service')}
                />
              )}

              {screen === 'list' && (
                <DraftList
                  items={items}
                  loaded={loaded}
                  onCreate={() => open(emptyDraft())}
                  onOpen={open}
                />
              )}

              {screen === 'form' && form && (
                <DraftForm
                  form={form}
                  setForm={setForm}
                  saved={saved}
                  working={working}
                  onCamera={() => setScreen('camera')}
                  onSave={save}
                  onRemind={schedule}
                  onCancelReminder={() =>
                    action(async () => {
                      await cancelReminder(saved.id);
                      setMessage('Pengingat draf dibatalkan.');
                    })
                  }
                  onDelete={() => deleteDraft(saved)}
                />
              )}

              {screen === 'detail' && form && (
                <DraftDetail
                  draft={form}
                  onContinue={() => setScreen('form')}
                  onBack={() => setScreen('list')}
                />
              )}

              {screen === 'missing' && (
                <View style={page.emptyCard}>
                  <Text style={page.emptyIcon}>⌕</Text>
                  <Text style={page.sectionTitle}>
                    Draf tidak ditemukan
                  </Text>
                  <Text style={page.mutedCenter}>
                    Draf dari pengingat ini sudah tidak tersedia di
                    perangkat.
                  </Text>
                  <Button
                    title="Lihat daftar draf"
                    onPress={() => setScreen('list')}
                  />
                </View>
              )}
            </ScrollView>
          </View>

          {/* Tetap terpasang saat berpindah tab agar sesi peran tidak hilang. */}
          <View
            style={[
              page.content,
              { display: showOnline ? 'flex' : 'none' },
            ]}
          >
            <Online
              drafts={items}
              claimLink={claimLink}
              clearLink={() => setClaimLink(null)}
            />
          </View>

          <BottomNavigation
            active={tab}
            onChange={navigate}
            disabled={working}
          />
        </>
      )}
    </SafeAreaView>
  );
}

function HomeScreen({ count, onCreate, onDrafts, onService }) {
  return (
    <>
      <View style={page.hero}>
        <View style={page.heroGlow} />
        <Badge text="Temu barang jadi lebih mudah" />
        <Text style={page.heroTitle}>
          Barang ditemukan?{'\n'}Bantu kembali ke pemiliknya.
        </Text>
        <Text style={page.heroText}>
          Foto barang, simpan laporannya, lalu bagikan melalui layanan
          kampus.
        </Text>
        <Button
          title="＋  Laporkan barang temuan"
          onPress={onCreate}
          style={{ marginTop: 8 }}
        />
      </View>

      <Text style={page.sectionTitle}>Cara kerjanya</Text>

      <View style={page.steps}>
        <View style={page.step}>
          <View style={page.stepNumber}>
            <Text style={page.stepNumberText}>01</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={page.stepTitle}>Foto dan simpan draf</Text>
            <Text style={styles.text}>
              Catat barang dan lokasi penemuannya di perangkatmu.
            </Text>
          </View>
        </View>

        <View style={page.stepDivider} />

        <View style={page.step}>
          <View style={page.stepNumber}>
            <Text style={page.stepNumberText}>02</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={page.stepTitle}>Bagikan laporan</Text>
            <Text style={styles.text}>
              Kirim draf berfoto saat layanan bersama tersedia.
            </Text>
          </View>
        </View>
      </View>

      <View style={page.sectionRow}>
        <Text style={page.sectionTitle}>Aktivitasmu</Text>
        <Pressable onPress={onDrafts} accessibilityRole="button">
          <Text style={page.textLink}>Lihat draf ›</Text>
        </Pressable>
      </View>

      <View style={page.activityCard}>
        <View style={page.activityIcon}>
          <Text style={page.activityIconText}>▤</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={page.stepTitle}>
            {count} draf tersimpan
          </Text>
          <Text style={styles.text}>
            Draf tersimpan secara lokal di perangkat ini.
          </Text>
        </View>
      </View>

      <View style={page.serviceCard}>
        <Badge text="Layanan bersama" tone="yellow" />
        <Text style={page.stepTitle}>
          Lihat laporan dan kelola klaim
        </Text>
        <Text style={styles.text}>
          Masuk memakai kode peran demo untuk mengakses laporan
          bersama.
        </Text>
        <Button
          title="Buka layanan"
          secondary
          onPress={onService}
        />
      </View>
    </>
  );
}

function DraftList({ items, loaded, onCreate, onOpen }) {
  return (
    <>
      <View style={page.sectionRow}>
        <View>
          <Text style={page.sectionTitle}>Draf saya</Text>
          <Text style={styles.text}>
            Tersimpan di perangkat ini
          </Text>
        </View>
        <Badge text={`${items.length} draf`} />
      </View>

      <Button
        title="＋  Buat laporan baru"
        disabled={!loaded}
        onPress={onCreate}
      />

      {!loaded && (
        <Text style={styles.text}>Memuat draf...</Text>
      )}

      {loaded && items.length === 0 && (
        <View style={page.emptyCard}>
          <Text style={page.emptyIcon}>▤</Text>
          <Text style={page.sectionTitle}>Belum ada draf</Text>
          <Text style={page.mutedCenter}>
            Barang yang kamu temukan bisa dicatat di sini dan
            dilanjutkan kapan saja.
          </Text>
          <Button
            title="Laporkan barang temuan"
            onPress={onCreate}
          />
        </View>
      )}

      {items.map((draft) => (
        <Pressable
          key={draft.id}
          accessibilityRole="button"
          accessibilityLabel={`Buka draf ${draft.title || 'tanpa nama'}`}
          onPress={() => onOpen(draft)}
          style={({ pressed }) => [
            page.draftCard,
            pressed && { opacity: 0.75 },
          ]}
        >
          {draft.photoUri ? (
            <Image
              source={{ uri: draft.photoUri }}
              style={page.draftImage}
              accessibilityLabel={`Foto ${draft.title}`}
            />
          ) : (
            <View style={page.imagePlaceholder}>
              <Text style={page.placeholderSymbol}>▧</Text>
            </View>
          )}

          <View style={{ flex: 1, gap: 5 }}>
            <Text style={page.draftTitle} numberOfLines={1}>
              {draft.title || 'Barang tanpa nama'}
            </Text>
            <Text style={styles.text} numberOfLines={1}>
              {draft.place || 'Lokasi belum diisi'}
            </Text>
            <Text style={page.dateText}>
              {formatDate(draft.updatedAt)}
            </Text>
          </View>

          <Text style={page.chevron}>›</Text>
        </Pressable>
      ))}
    </>
  );
}

function DraftForm({
  form,
  setForm,
  saved,
  working,
  onCamera,
  onSave,
  onRemind,
  onCancelReminder,
  onDelete,
}) {
  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <>
      <Text style={styles.text}>
        Catat informasi yang membantu pemilik mengenali barangnya.
      </Text>

      <View style={page.formCard}>
        <Text style={page.stepTitle}>Foto barang</Text>

        {form.photoUri ? (
          <Image
            source={{ uri: form.photoUri }}
            style={page.formPhoto}
            accessibilityLabel="Pratinjau barang temuan"
          />
        ) : (
          <View style={page.photoPlaceholder}>
            <Text style={page.photoSymbol}>▧</Text>
            <Text style={page.stepTitle}>Belum ada foto</Text>
            <Text style={page.mutedCenter}>
              Ambil foto barang dengan pencahayaan yang jelas.
            </Text>
          </View>
        )}

        <Button
          title={form.photoUri ? 'Ambil ulang foto' : 'Buka kamera'}
          secondary
          disabled={working}
          onPress={onCamera}
        />
      </View>

      <View style={page.formCard}>
        <Field
          label="Nama barang"
          placeholder="Contoh: Dompet hitam"
          value={form.title}
          maxLength={80}
          onChangeText={(value) => update('title', value)}
        />

        <Field
          label="Lokasi penemuan"
          placeholder="Contoh: Lobi perpustakaan"
          value={form.place}
          maxLength={100}
          onChangeText={(value) => update('place', value)}
        />

        <Field
          label="Catatan umum"
          placeholder="Tambahkan informasi yang aman dibagikan"
          value={form.note}
          maxLength={300}
          multiline
          inputStyle={{
            minHeight: 104,
            textAlignVertical: 'top',
          }}
          onChangeText={(value) => update('note', value)}
        />
      </View>

      <Button
        title={working ? 'Menyimpan...' : 'Simpan draf'}
        disabled={working}
        onPress={onSave}
      />

      {!!saved && (
        <>
          <View style={page.formCard}>
            <Badge text="Draf tersimpan" />
            <Text style={page.stepTitle}>Pengingat draf</Text>
            <Text style={styles.text}>
              Pilih kapan kamu ingin diingatkan untuk melanjutkan
              laporan.
            </Text>

            <View style={page.reminderRow}>
              <Button
                title="15 detik"
                secondary
                disabled={working}
                style={{ flex: 1 }}
                onPress={() => onRemind(15)}
              />
              <Button
                title="1 jam"
                secondary
                disabled={working}
                style={{ flex: 1 }}
                onPress={() => onRemind(3600)}
              />
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={working}
              onPress={onCancelReminder}
            >
              <Text style={page.textLink}>
                Batalkan pengingat
              </Text>
            </Pressable>
          </View>

          <Button
            title="Hapus draf"
            danger
            disabled={working}
            onPress={onDelete}
          />
        </>
      )}
    </>
  );
}

function DraftDetail({ draft, onContinue, onBack }) {
  return (
    <>
      {draft.photoUri ? (
        <Image
          source={{ uri: draft.photoUri }}
          style={page.detailPhoto}
          accessibilityLabel={`Foto ${draft.title}`}
        />
      ) : (
        <View style={page.photoPlaceholder}>
          <Text style={page.photoSymbol}>▧</Text>
          <Text style={styles.text}>Belum ada foto</Text>
        </View>
      )}

      <Badge text="Pengingat draf" tone="yellow" />

      <View style={page.formCard}>
        <Text style={page.detailTitle}>
          {draft.title || 'Barang tanpa nama'}
        </Text>
        <Text style={styles.text}>
          Lokasi: {draft.place || 'Belum diisi'}
        </Text>
        {!!draft.note && (
          <Text style={styles.text}>
            Catatan: {draft.note}
          </Text>
        )}
        <Text style={page.dateText}>
          Terakhir disimpan {formatDate(draft.updatedAt)}
        </Text>
      </View>

      <Button
        title="Lanjutkan draf"
        onPress={onContinue}
      />
      <Button
        title="Kembali ke daftar"
        secondary
        onPress={onBack}
      />
    </>
  );
}

function BottomNavigation({ active, onChange, disabled }) {
  const tabs = [
    { key: 'home', label: 'Beranda', symbol: '⌂' },
    { key: 'drafts', label: 'Draf', symbol: '▤' },
    { key: 'service', label: 'Layanan', symbol: '◎' },
  ];

  return (
    <View style={page.bottomNav}>
      {tabs.map((item) => {
        const selected = active === item.key;

        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(item.key)}
            style={page.navItem}
          >
            <View
              style={[
                page.navIcon,
                selected && page.navIconSelected,
              ]}
            >
              <Text
                style={[
                  page.navSymbol,
                  selected && { color: palette.green },
                ]}
              >
                {item.symbol}
              </Text>
            </View>
            <Text
              style={[
                page.navLabel,
                selected && page.navLabelSelected,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function formatDate(value) {
  if (!value) return 'Baru dibuat';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Waktu tidak tersedia';

  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const page = StyleSheet.create({
  content: {
    flex: 1,
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 17,
  },
  header: {
    minHeight: 78,
    paddingHorizontal: 20,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.pale,
  },
  brandSymbol: {
    color: palette.green,
    fontSize: 23,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.pale,
  },
  backArrow: {
    color: palette.green,
    fontSize: 32,
    lineHeight: 36,
  },
  headerEyebrow: {
    color: palette.green,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  headerTitle: {
    color: palette.ink,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  message: {
    marginHorizontal: 20,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: palette.pale,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  messageText: {
    flex: 1,
    color: palette.green,
    fontSize: 13,
    lineHeight: 19,
  },
  messageClose: {
    color: palette.green,
    fontSize: 23,
  },
  hero: {
    overflow: 'hidden',
    padding: 22,
    gap: 13,
    borderRadius: 24,
    backgroundColor: '#F0F9F2',
    borderWidth: 1,
    borderColor: '#DCF0E5',
  },
  heroGlow: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: '#FFF0BF',
    right: -70,
    top: -75,
    opacity: 0.7,
  },
  heroTitle: {
    color: palette.ink,
    fontSize: 27,
    fontWeight: '800',
    lineHeight: 35,
    letterSpacing: -0.7,
  },
  heroText: {
    color: palette.muted,
    fontSize: 15,
    lineHeight: 23,
  },
  sectionTitle: {
    color: palette.ink,
    fontSize: 19,
    fontWeight: '800',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  textLink: {
    color: palette.green,
    fontSize: 14,
    fontWeight: '700',
  },
  steps: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 15,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 13,
  },
  stepNumber: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: palette.pale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    color: palette.green,
    fontSize: 12,
    fontWeight: '800',
  },
  stepTitle: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: '700',
  },
  stepDivider: {
    height: 1,
    marginLeft: 49,
    backgroundColor: palette.border,
  },
  activityCard: {
    padding: 17,
    borderRadius: 18,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  activityIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: palette.pale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityIconText: {
    color: palette.green,
    fontSize: 23,
  },
  serviceCard: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#FFFDF3',
    borderWidth: 1,
    borderColor: '#F3E7B6',
    gap: 12,
  },
  emptyCard: {
    minHeight: 260,
    padding: 24,
    borderRadius: 20,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 13,
  },
  emptyIcon: {
    color: palette.green,
    fontSize: 55,
  },
  mutedCenter: {
    color: palette.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  draftCard: {
    minHeight: 112,
    padding: 12,
    borderRadius: 18,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  draftImage: {
    width: 83,
    height: 83,
    borderRadius: 13,
    backgroundColor: palette.pale,
  },
  imagePlaceholder: {
    width: 83,
    height: 83,
    borderRadius: 13,
    backgroundColor: palette.pale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderSymbol: {
    color: palette.green,
    fontSize: 29,
  },
  draftTitle: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  dateText: {
    color: palette.muted,
    fontSize: 12,
  },
  chevron: {
    color: palette.green,
    fontSize: 28,
  },
  formCard: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 16,
  },
  formPhoto: {
    width: '100%',
    height: 220,
    borderRadius: 15,
    backgroundColor: palette.pale,
  },
  photoPlaceholder: {
    minHeight: 180,
    padding: 18,
    borderRadius: 16,
    backgroundColor: palette.pale,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoSymbol: {
    color: palette.green,
    fontSize: 43,
  },
  reminderRow: {
    flexDirection: 'row',
    gap: 10,
  },
  detailPhoto: {
    width: '100%',
    height: 260,
    borderRadius: 20,
    backgroundColor: palette.pale,
  },
  detailTitle: {
    color: palette.ink,
    fontSize: 23,
    fontWeight: '800',
  },
  bottomNav: {
    minHeight: 73,
    paddingTop: 7,
    paddingHorizontal: 16,
    backgroundColor: palette.surface,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  navItem: {
    minWidth: 82,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  navIcon: {
    width: 43,
    height: 30,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconSelected: {
    backgroundColor: palette.pale,
  },
  navSymbol: {
    color: palette.muted,
    fontSize: 21,
    lineHeight: 25,
  },
  navLabel: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  navLabelSelected: {
    color: palette.green,
    fontWeight: '800',
  },
});