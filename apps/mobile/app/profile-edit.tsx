import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AMENITIES, COOKING, DEALBREAKERS, DIETS, DRINKING, GENDERS, GUESTS, INTERESTS, NOISE, OCCUPATIONS,
  PETS, PREF_GENDER, ROOM_TYPES, SLEEP, SMOKING, UTILITIES, WFH,
  type ListingMode, type ProfileInput,
} from '@nestmate/shared';
import { useApp, useBackend } from '../src/lib/auth';
import { friendlyError, type PhotoItem } from '../src/lib/backend';
import { pickPhoto } from '../src/lib/photos';
import { colors } from '../src/lib/theme';
import { Banner, Button, Chips, Field, Scale, Screen, Title, Toggle } from '../src/components/ui';
import { Photo } from '../src/components/Photo';
import { DateField } from '../src/components/DateField';

type Draft = Partial<ProfileInput>;
const STEPS = ['About you', 'Your place', 'Lifestyle', 'Roommate', 'Photos'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const num = (s: string) => {
  const n = parseInt(s.replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};
const str = (n: number | null | undefined) => (n == null ? '' : String(n));

/** Editable columns only — must match the column GRANTs in the migration. */
const WRITABLE: (keyof ProfileInput)[] = [
  'mode', 'display_name', 'age', 'gender', 'occupation', 'organization', 'bio', 'area', 'interests',
  'rent', 'deposit', 'room_type', 'private_bath', 'furnished', 'utilities', 'available_from',
  'min_lease_months', 'current_roommates', 'amenities', 'budget_min', 'budget_max', 'move_in', 'lease_months',
  'sleep', 'cleanliness', 'noise', 'guests', 'smoking', 'drinking', 'pets', 'wfh', 'cooking', 'diet',
  'pref_gender', 'pref_age_min', 'pref_age_max', 'dealbreakers',
];

function validate(step: number, d: Draft): string | null {
  if (step === 0) {
    if (!d.display_name?.trim()) return 'Add your first name.';
    if (!d.age || d.age < 18 || d.age > 99) return 'You must be 18 or older to use Nestmate.';
    if (!d.gender) return 'Choose a gender option.';
    if (!d.area || d.area.trim().length < 2) return 'Add your neighborhood or city.';
  }
  if (step === 1) {
    if (d.mode === 'has_room') {
      if (d.rent == null) return 'Add the monthly rent.';
      if (!d.room_type) return 'Choose the room type.';
      if (!d.available_from || !DATE.test(d.available_from)) return 'Add the available date as YYYY-MM-DD.';
    } else {
      if (d.budget_max == null) return 'Add your maximum budget.';
      if (d.budget_min != null && d.budget_min > d.budget_max) return 'Minimum budget is above maximum.';
      if (!d.move_in || !DATE.test(d.move_in)) return 'Add your move-in date as YYYY-MM-DD.';
    }
  }
  if (step === 3 && (d.pref_age_min ?? 18) > (d.pref_age_max ?? 99)) return 'Age range is reversed.';
  return null;
}

export default function ProfileEdit() {
  const backend = useBackend();
  const { session, profile, refresh: refreshProfile } = useApp();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: ListingMode; step?: string }>();
  const uid = session!.userId;
  const isNew = !profile;

  const [draft, setDraft] = useState<Draft>(() => profile
    ? Object.fromEntries(WRITABLE.map((k) => [k, profile[k]])) as Draft
    : { mode: params.mode ?? 'needs_room', interests: [], amenities: [], dealbreakers: [], pref_gender: 'Anyone', pref_age_min: 18, pref_age_max: 99 });
  const [step, setStep] = useState(params.step ? Number(params.step) : 0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [photos, setPhotos] = useState<PhotoItem[]>([]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const hasRoom = draft.mode === 'has_room';

  const loadPhotos = useCallback(async () => {
    const g = await backend.photos([uid]);
    setPhotos(g[uid] ?? []);
  }, [backend, uid]);
  useEffect(() => { if (step === 4) loadPhotos(); }, [step, loadPhotos]);

  async function save(): Promise<boolean> {
    for (let s = 0; s < 4; s++) {
      const v = validate(s, draft);
      if (v) { setStep(s); setErr(v); return false; }
    }
    setBusy(true); setErr('');
    const body: Record<string, unknown> = {};
    for (const k of WRITABLE) {
      const v = draft[k];
      body[k] = typeof v === 'string' ? (v.trim() || null) : v ?? null;
    }
    for (const k of ['interests', 'amenities', 'dealbreakers']) body[k] = body[k] ?? [];
    // Clear the other mode's listing fields so stale data never shows.
    if (hasRoom) Object.assign(body, { budget_min: null, budget_max: null, move_in: null, lease_months: null });
    else Object.assign(body, { rent: null, deposit: null, room_type: null, private_bath: null, furnished: null,
      utilities: null, available_from: null, min_lease_months: null, current_roommates: null, amenities: [] });

    try {
      await backend.saveProfile(body as Draft, isNew);
      await refreshProfile();
      return true;
    } catch (x) {
      setErr(friendlyError(x));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function next() {
    const v = validate(step, draft);
    if (v) return setErr(v);
    setErr('');
    if (step === 3) {
      if (await save()) setStep(4);
      return;
    }
    if (step === 4) {
      if (!photos.some((p) => p.kind === 'profile') && Platform.OS !== 'web') {
        Alert.alert('Add a photo of yourself', 'Profiles with a clear face photo get far more matches.', [
          { text: 'Add photo', style: 'cancel' },
          { text: 'Skip', onPress: () => finish() },
        ]);
        return;
      }
      return finish();
    }
    setStep(step + 1);
  }

  function finish() {
    if (router.canGoBack()) router.back();
    else router.replace('/verify');
  }

  async function addPhoto(kind: 'profile' | 'room') {
    try {
      setBusy(true);
      const pos = photos.filter((p) => p.kind === kind).length;
      const demo = backend.mode === 'demo';
      const bytes = await pickPhoto(demo ? 640 : 1440, demo ? 0.7 : 0.82);
      if (bytes) {
        await backend.uploadPhoto(bytes, kind, pos);
        await loadPhotos();
      }
    } catch (e) {
      Alert.alert('Upload failed', friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  const photoGrid = (kind: 'profile' | 'room', max: number) => {
    const list = photos.filter((p) => p.kind === kind);
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
        {list.map((p) => (
          <View key={p.id}>
            <Photo url={p.url} id={p.id} name="" style={{ width: 100, height: 125, borderRadius: 12 }} />
            <Pressable accessibilityLabel="Remove photo" onPress={async () => { await backend.deletePhoto(p); loadPhotos(); }}
              style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 12, padding: 3 }}>
              <Ionicons name="close" size={16} color="#fff" />
            </Pressable>
          </View>
        ))}
        {list.length < max && (
          <Pressable onPress={() => addPhoto(kind)} disabled={busy} accessibilityLabel={`Add ${kind} photo`}
            style={{ width: 100, height: 125, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={28} color={colors.muted} />
          </Pressable>
        )}
      </View>
    );
  };

  const progress = useMemo(() => `${step + 1} of ${STEPS.length}`, [step]);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <Pressable onPress={() => (step > 0 ? setStep(step - 1) : router.canGoBack() && router.back())} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.ink} />
        </Pressable>
        <Text style={{ color: colors.muted, fontWeight: '600' }}>{progress}</Text>
      </View>
      <View style={{ height: 4, backgroundColor: colors.line, borderRadius: 2, marginBottom: 20 }}>
        <View style={{ width: `${((step + 1) / STEPS.length) * 100}%`, height: 4, backgroundColor: colors.green, borderRadius: 2 }} />
      </View>
      <Title>{STEPS[step]}</Title>

      {step === 0 && (
        <>
          <Chips label="I'm here because" options={['I have a room', 'I need a room'] as const}
            value={hasRoom ? 'I have a room' : 'I need a room'}
            onChange={(v: string | null) => v && set('mode', v === 'I have a room' ? 'has_room' : 'needs_room')} />
          <Field label="First name" value={draft.display_name ?? ''} onChangeText={(t) => set('display_name', t)} maxLength={40} autoComplete="given-name" />
          <Field label="Age" value={str(draft.age)} onChangeText={(t) => set('age', num(t) ?? undefined)} keyboardType="number-pad" maxLength={2}
            hint="Must match your ID if you verify it." />
          <Chips label="Gender" options={GENDERS} value={draft.gender} onChange={(v) => set('gender', v)} />
          <Chips label="Occupation" options={OCCUPATIONS} value={draft.occupation} onChange={(v) => set('occupation', v)} />
          <Field label="School or employer" value={draft.organization ?? ''} onChangeText={(t) => set('organization', t)} maxLength={80} placeholder="e.g. Binghamton University" />
          <Field label="Neighborhood or city" value={draft.area ?? ''} onChangeText={(t) => set('area', t)} maxLength={80} placeholder="e.g. Vestal, NY"
            hint="Don't add your street address — share it only after you've met." />
          <Field label="About you" value={draft.bio ?? ''} onChangeText={(t) => set('bio', t)} multiline maxLength={800}
            placeholder="What's a normal week like for you? What makes a great roommate?" />
          <Chips label="Interests (up to 8)" options={INTERESTS} value={draft.interests} multi max={8} onChange={(v) => set('interests', v)} />
        </>
      )}

      {step === 1 && hasRoom && (
        <>
          <Field label="Monthly rent ($)" value={str(draft.rent)} onChangeText={(t) => set('rent', num(t))} keyboardType="number-pad" />
          <Field label="Security deposit ($)" value={str(draft.deposit)} onChangeText={(t) => set('deposit', num(t))} keyboardType="number-pad" />
          <Chips label="Room type" options={ROOM_TYPES} value={draft.room_type} onChange={(v) => set('room_type', v)} />
          <Toggle label="Private bathroom?" value={draft.private_bath} onChange={(v) => set('private_bath', v)} />
          <Toggle label="Furnished?" value={draft.furnished} onChange={(v) => set('furnished', v)} />
          <Chips label="Utilities" options={UTILITIES} value={draft.utilities} onChange={(v) => set('utilities', v)} />
          <DateField label="Available from" value={draft.available_from} onChange={(d) => set('available_from', d)} />
          <Field label="Minimum lease (months)" value={str(draft.min_lease_months)} onChangeText={(t) => set('min_lease_months', num(t))} keyboardType="number-pad" maxLength={2} />
          <Field label="Current roommates" value={str(draft.current_roommates)} onChangeText={(t) => set('current_roommates', num(t))} keyboardType="number-pad" maxLength={2} />
          <Chips label="Amenities" options={AMENITIES} value={draft.amenities} multi onChange={(v) => set('amenities', v)} />
        </>
      )}
      {step === 1 && !hasRoom && (
        <>
          <Field label="Budget — minimum ($/month)" value={str(draft.budget_min)} onChangeText={(t) => set('budget_min', num(t))} keyboardType="number-pad" />
          <Field label="Budget — maximum ($/month)" value={str(draft.budget_max)} onChangeText={(t) => set('budget_max', num(t))} keyboardType="number-pad" />
          <DateField label="Move-in date" value={draft.move_in} onChange={(d) => set('move_in', d)} />
          <Field label="How long? (months)" value={str(draft.lease_months)} onChangeText={(t) => set('lease_months', num(t))} keyboardType="number-pad" maxLength={2} />
        </>
      )}

      {step === 2 && (
        <>
          <Chips label="Sleep schedule" options={SLEEP} value={draft.sleep} onChange={(v) => set('sleep', v)} />
          <Scale label="Cleanliness" value={draft.cleanliness} onChange={(n) => set('cleanliness', n)} low="Relaxed" high="Spotless" />
          <Chips label="Noise at home" options={NOISE} value={draft.noise} onChange={(v) => set('noise', v)} />
          <Chips label="Guests over" options={GUESTS} value={draft.guests} onChange={(v) => set('guests', v)} />
          <Chips label="Smoking" options={SMOKING} value={draft.smoking} onChange={(v) => set('smoking', v)} />
          <Chips label="Drinking" options={DRINKING} value={draft.drinking} onChange={(v) => set('drinking', v)} />
          <Chips label="Pets" options={PETS} value={draft.pets} onChange={(v) => set('pets', v)} />
          <Chips label="Work or study from home" options={WFH} value={draft.wfh} onChange={(v) => set('wfh', v)} />
          <Chips label="Cooking" options={COOKING} value={draft.cooking} onChange={(v) => set('cooking', v)} />
          <Chips label="Diet" options={DIETS} value={draft.diet as (typeof DIETS)[number]} onChange={(v) => set('diet', v)} />
        </>
      )}

      {step === 3 && (
        <>
          <Chips label="Roommate gender" options={PREF_GENDER} value={draft.pref_gender} onChange={(v) => v && set('pref_gender', v)} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Field label="Age from" value={str(draft.pref_age_min)} onChangeText={(t) => set('pref_age_min', num(t) ?? 18)} keyboardType="number-pad" maxLength={2} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Age to" value={str(draft.pref_age_max)} onChangeText={(t) => set('pref_age_max', num(t) ?? 99)} keyboardType="number-pad" maxLength={2} />
            </View>
          </View>
          <Chips label="Dealbreakers" options={DEALBREAKERS} value={draft.dealbreakers} multi onChange={(v) => set('dealbreakers', v)} />
          <Banner text="Your roommate-gender and age preferences work both ways: you only see people whose preferences include you, too." />
        </>
      )}

      {step === 4 && (
        <>
          <Text style={{ fontWeight: '700', marginBottom: 8, color: colors.ink }}>Photos of you (up to 6)</Text>
          {photoGrid('profile', 6)}
          {hasRoom && (
            <>
              <Text style={{ fontWeight: '700', marginBottom: 8, color: colors.ink }}>Photos of the room and place (up to 6)</Text>
              {photoGrid('room', 6)}
            </>
          )}
          <Banner text="Location data is stripped from photos before upload. Photos are only visible to verified members." icon="lock-closed" />
        </>
      )}

      {err ? <Text style={{ color: '#A6381F', marginBottom: 12 }}>{err}</Text> : null}
      <Button label={step === 3 ? (isNew ? 'Create profile' : 'Save') : step === 4 ? 'Done' : 'Next'} onPress={next} loading={busy} />
      {!isNew && step < 3 && (
        <>
          <View style={{ height: 10 }} />
          <Button label="Save changes" kind="ghost" disabled={busy} onPress={async () => { if (await save()) router.back(); }} />
        </>
      )}
    </Screen>
  );
}
