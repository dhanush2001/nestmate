'use client';
import { useRouter } from 'next/navigation';
import { Icon } from '@/client/ui';

export default function Onboarding() {
  const router = useRouter();
  return (
    <div className="nm-scroll">
      <h1 className="nm-h1" style={{ marginTop: 18 }}>What brings you here?</h1>
      <p className="nm-sub">You can switch this later.</p>
      <button className="nm-choice" onClick={() => router.push('/app/edit?mode=has_room')}>
        <span className="nm-ico"><Icon name="key" size={24} /></span>
        <h3>I have a room</h3>
        <p>List your spare room and find someone great to share with.</p>
      </button>
      <button className="nm-choice" onClick={() => router.push('/app/edit?mode=needs_room')}>
        <span className="nm-ico"><Icon name="search" size={24} /></span>
        <h3>I need a room</h3>
        <p>Browse rooms, or team up with other seekers to find a place together.</p>
      </button>
    </div>
  );
}
