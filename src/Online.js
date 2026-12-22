import { useEffect, useRef, useState } from 'react';
import {
  Image,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { api } from './api';
import { encodePhoto } from './drafts';
import { registerPush } from './notifications';
import {
  Button,
  Field,
  styles,
} from './ui';

const roleNames = {
  finder: 'Penemu',
  owner: 'Pemilik',
  officer: 'Petugas',
};

const claimStatus = {
  pending: 'Menunggu verifikasi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  collected: 'Sudah diambil',
};

export default function Online({
  drafts,
  claimLink,
  clearLink,
}) {
  const [code, setCode] = useState('');
  const [session, setSession] = useState(null);
  const [reports, setReports] = useState([]);
  const [claims, setClaims] = useState([]);
  const [selected, setSelected] = useState(null);
  const [chosenReport, setChosenReport] =
    useState(null);
  const [proof, setProof] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const lock = useRef(false);
  const attemptedLink = useRef(null);

  async function run(task) {
    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    setMessage('');

    try {
      await task();
    } catch (err) {
      setMessage(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function refresh(auth = session) {
    const reportsResult = await api(
      '/reports',
      auth.code
    );

    setReports(reportsResult.reports);

    if (auth.role !== 'finder') {
      const claimsResult = await api(
        '/claims',
        auth.code
      );

      setClaims(claimsResult.claims);
    }
  }

  async function openClaim(id) {
    const data = await api(
      '/claims/' + encodeURIComponent(id),
      session.code
    );

    setSelected(data.claim);
  }

  useEffect(() => {
    if (
      session?.role !== 'owner' ||
      !claimLink ||
      busy ||
      attemptedLink.current === claimLink
    ) {
      return;
    }

    attemptedLink.current = claimLink;

    run(async () => {
      await openClaim(claimLink.id);
      clearLink();
    });
  }, [session, claimLink, busy]);

  function login() {
    run(async () => {
      const candidate = code.trim();

      const { role } = await api(
        '/session',
        candidate
      );

      const auth = {
        role,
        code: candidate,
      };

      setSession(auth);
      setCode('');
      setClaims([]);

      await refresh(auth);
    });
  }

  function publish(draft) {
    run(async () => {
      if (!draft.photoUri) {
        throw new Error(
          'Simpan draf dengan foto sebelum mengirim.'
        );
      }

      const result = await api(
        '/reports',
        session.code,
        {
          id: draft.id,
          title: draft.title,
          place: draft.place,
          note: draft.note,
          photo: await encodePhoto(
            draft.photoUri
          ),
        }
      );

      setMessage(
        'Laporan tercatat: ' +
          result.report.title
      );

      await refresh();
    });
  }

  function claim() {
    run(async () => {
      await api(
        '/claims',
        session.code,
        {
          reportId:
            chosenReport.id,
          proof,
        }
      );

      setProof('');
      setChosenReport(null);

      setMessage(
        'Klaim sudah dikirim ke petugas.'
      );

      await refresh();
    });
  }

  function changeClaim(
    id,
    action,
    decision
  ) {
    run(async () => {
      const result = await api(
        '/claims/' +
          encodeURIComponent(id) +
          '/' +
          action,

        session.code,

        decision
          ? { decision }
          : {}
      );

      setSelected(result.claim);

      const push =
        result.claim.pushStatus;

      setMessage(
        'Status: ' +
          claimStatus[
            result.claim.status
          ] +
          (push
            ? '. Push: ' + push
            : '')
      );

      await refresh();
    });
  }

  return (
    <ScrollView
      contentContainerStyle={
        styles.body
      }
      keyboardShouldPersistTaps="handled"
    >
      {!!message && (
        <Text
          accessibilityLiveRegion="polite"
          style={styles.text}
        >
          {message}
        </Text>
      )}

      {!session ? (
        <>
          <Text style={styles.label}>
            Masuk ke layanan demo
          </Text>

          <Text style={styles.text}>
            Gunakan kode peran yang
            dibagikan dosen. Draf lokal
            tetap dapat dipakai.
          </Text>

          {!!claimLink && (
            <Text style={styles.text}>
              Masuk sebagai pemilik
              untuk membuka klaim
              dari notifikasi.
            </Text>
          )}

          <Field
            label="Kode peran"
            value={code}
            onChangeText={setCode}
            autoCapitalize="none"
            secureTextEntry
          />

          <Button
            title="Masuk"
            onPress={login}
            disabled={
              !code.trim() ||
              busy
            }
          />
        </>
      ) : (
        <>
          <Text style={styles.label}>
            {roleNames[
              session.role
            ]}
          </Text>

          <View style={styles.row}>
            <Button
              title="Muat ulang"
              secondary
              disabled={busy}
              onPress={() =>
                run(() =>
                  refresh()
                )
              }
            />

            <Button
              title="Keluar"
              secondary
              disabled={busy}
              onPress={() => {
                setSession(null);
                setSelected(null);
                setChosenReport(
                  null
                );
                setProof('');
                setMessage('');
                attemptedLink.current =
                  null;
              }}
            />
          </View>

          {session.role ===
            'finder' && (
            <>
              <Text
                style={
                  styles.label
                }
              >
                Kirim draf lokal
              </Text>

              {!drafts.length && (
                <Text
                  style={
                    styles.text
                  }
                >
                  Buat draf
                  berfoto di tab
                  Draf.
                </Text>
              )}

              {drafts.map(
                (draft) => (
                  <View
                    style={
                      styles.card
                    }
                    key={
                      draft.id
                    }
                  >
                    <Text
                      style={
                        styles.text
                      }
                    >
                      {
                        draft.title
                      }
                    </Text>

                    <Button
                      title="Kirim laporan berfoto"
                      disabled={
                        busy ||
                        !draft.photoUri
                      }
                      onPress={() =>
                        publish(
                          draft
                        )
                      }
                    />
                  </View>
                )
              )}

              <Text
                style={
                  styles.label
                }
              >
                Laporan yang
                sudah tercatat
              </Text>

              {reports.map(
                (report) => (
                  <Text
                    style={
                      styles.text
                    }
                    key={
                      report.id
                    }
                  >
                    {
                      report.title
                    }
                  </Text>
                )
              )}
            </>
          )}

          {session.role ===
            'owner' && (
            <>
              <Button
                title="Daftarkan HP untuk push"
                disabled={busy}
                onPress={() =>
                  run(
                    async () => {
                      const pushToken =
                        await registerPush();

                      await api(
                        '/device',
                        session.code,
                        {
                          pushToken,
                        }
                      );

                      setMessage(
                        'HP terdaftar untuk menerima perubahan klaim.'
                      );
                    }
                  )
                }
              />

              <Text
                style={
                  styles.label
                }
              >
                Barang yang bisa
                diklaim
              </Text>

              {reports.map(
                (report) => (
                  <View
                    style={
                      styles.card
                    }
                    key={
                      report.id
                    }
                  >
                    {!!report.photo && (
                      <Image
                        style={
                          styles.photo
                        }
                        source={{
                          uri: report.photo,
                        }}
                      />
                    )}

                    <Text
                      style={
                        styles.label
                      }
                    >
                      {
                        report.title
                      }
                    </Text>

                    <Text
                      style={
                        styles.text
                      }
                    >
                      {
                        report.place
                      }
                    </Text>

                    {!!report.note && (
                      <Text
                        style={
                          styles.text
                        }
                      >
                        {
                          report.note
                        }
                      </Text>
                    )}

                    <Button
                      title="Ajukan klaim"
                      disabled={
                        busy
                      }
                      onPress={() => {
                        setChosenReport(
                          report
                        );
                        setProof(
                          ''
                        );
                      }}
                    />
                  </View>
                )
              )}

              {chosenReport && (
                <View
                  style={
                    styles.card
                  }
                >
                  <Text
                    style={
                      styles.label
                    }
                  >
                    Klaim:{' '}
                    {
                      chosenReport.title
                    }
                  </Text>

                  <Field
                    label="Ciri pembeda untuk petugas"
                    value={
                      proof
                    }
                    onChangeText={
                      setProof
                    }
                    maxLength={
                      300
                    }
                    multiline
                  />

                  <Button
                    title="Kirim klaim"
                    disabled={
                      busy ||
                      proof.trim()
                        .length <
                        5
                    }
                    onPress={
                      claim
                    }
                  />

                  <Button
                    title="Batal"
                    secondary
                    onPress={() =>
                      setChosenReport(
                        null
                      )
                    }
                  />
                </View>
              )}
            </>
          )}

          {session.role !==
            'finder' && (
            <>
              <Text
                style={
                  styles.label
                }
              >
                Daftar klaim
              </Text>

              {!claims.length && (
                <Text
                  style={
                    styles.text
                  }
                >
                  Belum ada
                  klaim.
                </Text>
              )}

              {claims.map(
                (item) => (
                  <View
                    style={
                      styles.card
                    }
                    key={
                      item.id
                    }
                  >
                    <Text
                      style={
                        styles.text
                      }
                    >
                      {
                        item.title
                      }{' '}
                      ·{' '}
                      {
                        claimStatus[
                          item.status
                        ]
                      }
                    </Text>

                    <Button
                      title="Lihat detail klaim"
                      secondary
                      disabled={
                        busy
                      }
                      onPress={() =>
                        run(() =>
                          openClaim(
                            item.id
                          )
                        )
                      }
                    />
                  </View>
                )
              )}
            </>
          )}

          {selected && (
            <View
              style={
                styles.card
              }
            >
              <Text
                style={
                  styles.label
                }
              >
                {
                  selected.title
                }
              </Text>

              <Text
                style={
                  styles.text
                }
              >
                {
                  claimStatus[
                    selected.status
                  ]
                }
              </Text>

              <Text
                style={
                  styles.text
                }
              >
                Lokasi temuan:{' '}
                {
                  selected.place
                }
              </Text>

              {session.role ===
                'officer' && (
                <>
                  <Text
                    style={
                      styles.text
                    }
                  >
                    Ciri pembeda:{' '}
                    {
                      selected.proof
                    }
                  </Text>

                  {!!selected.pushStatus && (
                    <Text
                      style={
                        styles.text
                      }
                    >
                      Push:{' '}
                      {
                        selected.pushStatus
                      }
                    </Text>
                  )}

                  {selected.status ===
                    'pending' && (
                    <>
                      <Button
                        title="Setujui klaim"
                        disabled={
                          busy
                        }
                        onPress={() =>
                          changeClaim(
                            selected.id,
                            'decision',
                            'approved'
                          )
                        }
                      />

                      <Button
                        title="Tolak klaim"
                        secondary
                        disabled={
                          busy
                        }
                        onPress={() =>
                          changeClaim(
                            selected.id,
                            'decision',
                            'rejected'
                          )
                        }
                      />
                    </>
                  )}

                  {selected.status ===
                    'approved' && (
                    <>
                      <Button
                        title="Catat barang sudah diambil"
                        disabled={
                          busy
                        }
                        onPress={() =>
                          changeClaim(
                            selected.id,
                            'collect'
                          )
                        }
                      />

                      {!selected.ticket && (
                        <Button
                          title="Coba kirim push lagi"
                          secondary
                          disabled={
                            busy
                          }
                          onPress={() =>
                            changeClaim(
                              selected.id,
                              'notify'
                            )
                          }
                        />
                      )}

                      {!!selected.ticket && (
                        <Button
                          title="Periksa tanda terima push"
                          secondary
                          disabled={
                            busy
                          }
                          onPress={() =>
                            changeClaim(
                              selected.id,
                              'receipt'
                            )
                          }
                        />
                      )}
                    </>
                  )}
                </>
              )}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}