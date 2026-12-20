'use client';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AMENITIES, COOKING, DEALBREAKERS, DIETS, DRINKING, GENDERS, GUESTS, INTERESTS, NOISE, OCCUPATIONS,
  PETS, PREF_GENDER, ROOM_TYPES, SLEEP, SMOKING, UTILITIES, WFH,
  type ListingMode, type ProfileInput,
} from '@nestmate/shared';
import { useApp, useBackend } from '@/client/AppContext';
import { friendlyError, type PhotoItem } from '@/client/backend';
import { prepareImage } from '@/client/image';
import { Banner, Button, Chips, Field, Icon, Photo, Scale, YesNo } from '@/client/ui';

type Draft = Partial<ProfileInput>;
const STEPS = ['About you', 'Your place', 'Lifestyle', 'Your ideal roommate', 'Photos'] as const;
const WRITABLE: (keyof ProfileInput)[] = [
  'mode', 'display_name', 'age', 'gender', 'occupation', 'organization', 'bio', 'area', 'interests',
  'rent', 'deposit', 'room_type', 'private_bath', 'furnished', 'utilities', 'available_from',
  'min_lease_months', 'current_roommates', 'amenities', 'budget_min', 'budget_max', 'move_in', 'lease_months',
  'sleep', 'cleanliness', 'noise', 'guests', 'smoking', 'drinking', 'pets', 'wfh', 'cooking', 'diet',
  'pref_gender', 'pref_age_min', 'pref_age_max', 'dealbreakers',
];
const num = (s: string) => { const n = parseInt(s.replace(/[^\d]/g, ''), 10); return Number.isFinite(n) ? n : null; };
const str = (n: number | null | undefined) => (n == null ? '' : String(n));
const today = () => new Date().toISOString().slice(0, 10);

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
      if (!d.available_from) return 'Add the date the room is available.';
    } else {
      if (d.budget_max == null) return 'Add your maximum budget.';
      if (d.budget_min != null && d.budget_min > d.budget_max) return 'Minimum budget is above the maximum.';
      if (!d.move_in) return 'Add your move-in date.';
    }
  }
  if (step === 3 && (d.pref_age_min ?? 18) > (d.pref_age_max ?? 99)) return 'Age range is reversed.';
  return null;
}

function Editor() {
  const backend = useBackend();
  const { profile, session, refresh } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const isNew = !profile;
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadKind, setUploadKind] = useState<'profile' | 'room'>('profile');

  const [draft, setDraft] = useState<Draft>(() => profile
    ? Object.fromEntries(WRITABLE.map((k) => [k, profile[k]])) as Draft
    : { mode: (params.get('mode') as ListingMode) ?? 'needs_room', interests: [], amenities: [], dealbreakers: [], pref_gender: 'Anyone', pref_age_min: 18, pref_age_max: 99 });
  const [step, setStep] = useState(Number(params.get('step') ?? 0));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const hasRoom = draft.mode === 'has_room';

  const loadPhotos = useCallback(async () => {
    if (!session) return;
    const g = await backend.photos([session.userId]);
    setPhotos(g[session.userId] ?? []);
  }, [backend, session]);
  useEffect(() => { if (step === 4) loadPhotos(); }, [step, loadPhotos]);
  useEffect(() => { document.querySelector('.nm-scroll')?.scrollTo({ top: 0 }); }, [step]);

  async function save(): Promise<boolean> {
    for (let s = 0; s < 4; s++) { const v = validate(s, draft); if (v) { setStep(s); setErr(v); return false; } }
    setBusy(true); setErr('');
    const body: Record<string, unknown> = {};
    for (const k of WRITABLE) { const v = draft[k]; body[k] = typeof v === 'string' ? (v.trim() || null) : v ?? null; }
    for (const k of ['interests', 'amenities', 'dealbreakers']) body[k] = body[k] ?? [];
    if (hasRoom) Object.assign(body, { budget_min: null, budget_max: null, move_in: null, lease_months: null });
    else Object.assign(body, { rent: null, deposit: null, room_type: null, private_bath: null, furnished: null, utilities: null,
      available_from: null, min_lease_months: null, current_roommates: null, amenities: [] });
    try { await backend.saveProfile(body as Draft, isNew); await refresh(); return true; }
    catch (x) { setErr(friendlyError(x)); return false; }
    finally { setBusy(false); }
  }

  async function next() {
    const v = validate(step, draft);
    if (v) return setErr(v);
    setErr('');
    if (step === 3) { if (await save()) setStep(4); return; }
    if (step === 4) {
      const noPhoto = !photos.some((p) => p.kind === 'profile');
      if (noPhoto && window.confirm('Add a photo of yourself? Profiles with a clear photo get far more matches.\n\nOK = add one now, Cancel = skip for now.')) {
        setUploadKind('profile'); fileRef.current?.click(); return;
      }
      router.push(isNew ? '/app/verify' : '/app/me');
      return;
    }
    setStep(step + 1);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setErr('');
    try {
      const blob = await prepareImage(file, backend.mode === 'demo' ? 640 : 1440, backend.mode === 'demo' ? 0.72 : 0.82);
      await backend.uploadPhoto(blob, uploadKind, photos.filter((p) => p.kind === uploadKind).length);
      await loadPhotos();
    } catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }

  const grid = (kind: 'profile' | 'room') => {
    const list = photos.filter((p) => p.kind === kind);
    return (
      <div className="nm-photos">
        {list.map((p) => (
          <div key={p.id}>
            <Photo url={p.url} id={p.id} name="" />
            <button className="nm-rm" aria-label="Remove photo" onClick={async () => { await backend.deletePhoto(p); loadPhotos(); }}><Icon name="x" size={14} /></button>
          </div>
        ))}
        {list.length < 6 && (
          <button className="nm-addphoto" disabled={busy} aria-label={`Add ${kind} photo`}
            onClick={() => { setUploadKind(kind); fileRef.current?.click(); }}><Icon name="plus" size={28} /></button>
        )}
      </div>
    );
  };

  return (
    <div className="nm-scroll">
      <div className="nm-row" style={{ justifyContent: 'space-between' }}>
        <button className="nm-back" aria-label="Back" onClick={() => (step > 0 ? setStep(step - 1) : router.back())}><Icon name="back" size={26} /></button>
        <span className="nm-hint" style={{ fontWeight: 700 }}>{step + 1} of {STEPS.length}</span>
      </div>
      <div className="nm-progress"><div style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
      <h1 className="nm-h1" style={{ marginBottom: 18 }}>{STEPS[step]}</h1>

      {step === 0 && (<>
        <Chips label="I'm here because" options={['I have a room', 'I need a room'] as const} value={hasRoom ? 'I have a room' : 'I need a room'}
          onChange={((v: string | null) => v && set('mode', v === 'I have a room' ? 'has_room' : 'needs_room')) as never} />
        <Field label="First name" value={draft.display_name ?? ''} maxLength={40} autoComplete="given-name" onChange={(e) => set('display_name', e.target.value)} />
        <Field label="Age" inputMode="numeric" maxLength={2} value={str(draft.age)} onChange={(e) => set('age', num(e.target.value) ?? undefined)} hint="Must match your ID if you verify it." />
        <Chips label="Gender" options={GENDERS} value={draft.gender} onChange={((v: string) => set('gender', v)) as never} />
        <Chips label="Occupation" options={OCCUPATIONS} value={draft.occupation} onChange={((v: string) => set('occupation', v)) as never} />
        <Field label="School or employer" maxLength={80} value={draft.organization ?? ''} onChange={(e) => set('organization', e.target.value)} placeholder="e.g. Binghamton University" />
        <Field label="Neighborhood or city" maxLength={80} value={draft.area ?? ''} onChange={(e) => set('area', e.target.value)} placeholder="e.g. Vestal"
          hint="Don't add your street address. Share it only after you've met." />
        <Field label="About you" textarea maxLength={800} value={draft.bio ?? ''} onChange={(e) => set('bio', e.target.value)}
          placeholder="What's a normal week like for you? What makes a great roommate?" />
        <Chips label="Interests (up to 8)" options={INTERESTS} value={draft.interests} multi max={8} onChange={((v: string[]) => set('interests', v)) as never} />
      </>)}

      {step === 1 && hasRoom && (<>
        <div className="nm-two">
          <Field label="Monthly rent ($)" inputMode="numeric" value={str(draft.rent)} onChange={(e) => set('rent', num(e.target.value))} />
          <Field label="Deposit ($)" inputMode="numeric" value={str(draft.deposit)} onChange={(e) => set('deposit', num(e.target.value))} />
        </div>
        <Chips label="Room type" options={ROOM_TYPES} value={draft.room_type} onChange={((v: string) => set('room_type', v)) as never} />
        <YesNo label="Private bathroom?" value={draft.private_bath} onChange={(v) => set('private_bath', v)} />
        <YesNo label="Furnished?" value={draft.furnished} onChange={(v) => set('furnished', v)} />
        <Chips label="Utilities" options={UTILITIES} value={draft.utilities} onChange={((v: string) => set('utilities', v)) as never} />
        <Field label="Available from" type="date" min={today()} value={draft.available_from ?? ''} onChange={(e) => set('available_from', e.target.value)} />
        <div className="nm-two">
          <Field label="Min. lease (months)" inputMode="numeric" maxLength={2} value={str(draft.min_lease_months)} onChange={(e) => set('min_lease_months', num(e.target.value))} />
          <Field label="Current roommates" inputMode="numeric" maxLength={2} value={str(draft.current_roommates)} onChange={(e) => set('current_roommates', num(e.target.value))} />
        </div>
        <Chips label="Amenities" options={AMENITIES} value={draft.amenities} multi onChange={((v: string[]) => set('amenities', v)) as never} />
      </>)}
      {step === 1 && !hasRoom && (<>
        <div className="nm-two">
          <Field label="Budget from ($/mo)" inputMode="numeric" value={str(draft.budget_min)} onChange={(e) => set('budget_min', num(e.target.value))} />
          <Field label="Budget up to ($/mo)" inputMode="numeric" value={str(draft.budget_max)} onChange={(e) => set('budget_max', num(e.target.value))} />
        </div>
        <Field label="Move-in date" type="date" min={today()} value={draft.move_in ?? ''} onChange={(e) => set('move_in', e.target.value)} />
        <Field label="How long? (months)" inputMode="numeric" maxLength={2} value={str(draft.lease_months)} onChange={(e) => set('lease_months', num(e.target.value))} />
      </>)}

      {step === 2 && (<>
        <Chips label="Sleep schedule" options={SLEEP} value={draft.sleep} onChange={((v: string) => set('sleep', v)) as never} />
        <Scale label="Cleanliness" value={draft.cleanliness} onChange={(n) => set('cleanliness', n)} low="Relaxed" high="Spotless" />
        <Chips label="Noise at home" options={NOISE} value={draft.noise} onChange={((v: string) => set('noise', v)) as never} />
        <Chips label="Guests over" options={GUESTS} value={draft.guests} onChange={((v: string) => set('guests', v)) as never} />
        <Chips label="Smoking" options={SMOKING} value={draft.smoking} onChange={((v: string) => set('smoking', v)) as never} />
        <Chips label="Drinking" options={DRINKING} value={draft.drinking} onChange={((v: string) => set('drinking', v)) as never} />
        <Chips label="Pets" options={PETS} value={draft.pets} onChange={((v: string) => set('pets', v)) as never} />
        <Chips label="Work or study from home" options={WFH} value={draft.wfh} onChange={((v: string) => set('wfh', v)) as never} />
        <Chips label="Cooking" options={COOKING} value={draft.cooking} onChange={((v: string) => set('cooking', v)) as never} />
        <Chips label="Diet" options={DIETS} value={draft.diet as (typeof DIETS)[number]} onChange={((v: string) => set('diet', v)) as never} />
      </>)}

      {step === 3 && (<>
        <Chips label="Roommate gender" options={PREF_GENDER} value={draft.pref_gender} onChange={((v: string | null) => v && set('pref_gender', v)) as never} />
        <div className="nm-two">
          <Field label="Age from" inputMode="numeric" maxLength={2} value={str(draft.pref_age_min)} onChange={(e) => set('pref_age_min', num(e.target.value) ?? 18)} />
          <Field label="Age to" inputMode="numeric" maxLength={2} value={str(draft.pref_age_max)} onChange={(e) => set('pref_age_max', num(e.target.value) ?? 99)} />
        </div>
        <Chips label="Dealbreakers" options={DEALBREAKERS} value={draft.dealbreakers} multi onChange={((v: string[]) => set('dealbreakers', v)) as never} />
        <Banner>Gender and age preferences work both ways: you only see people whose preferences include you, too.</Banner>
      </>)}

      {step === 4 && (<>
        <span className="nm-label">Photos of you (up to 6)</span>
        {grid('profile')}
        {hasRoom && (<><span className="nm-label">Photos of the room and place (up to 6)</span>{grid('room')}</>)}
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onFile} />
        <Banner icon="lock">Location data is stripped from photos before upload. Photos are only visible to verified members.</Banner>
      </>)}

      {err && <p className="nm-error" style={{ marginBottom: 12 }}>{err}</p>}
      <div className="nm-stack">
        <Button onClick={next} loading={busy}>{step === 3 ? (isNew ? 'Create profile' : 'Save') : step === 4 ? 'Done' : 'Next'}</Button>
        {!isNew && step < 3 && <Button kind="ghost" disabled={busy} onClick={async () => { if (await save()) router.push('/app/me'); }}>Save changes</Button>}
      </div>
    </div>
  );
}

export default function EditPage() {
  return <Suspense fallback={null}><Editor /></Suspense>;
}
