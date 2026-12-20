// Row shapes mirror the public schema (snake_case) so rows can be used directly.
export type ListingMode = 'has_room' | 'needs_room';
export type ProfileStatus = 'active' | 'paused' | 'banned';

export interface Profile {
  id: string;
  mode: ListingMode;
  display_name: string;
  age: number;
  gender: string;
  occupation: string | null;
  organization: string | null;
  bio: string | null;
  area: string;
  interests: string[];

  rent: number | null;
  deposit: number | null;
  room_type: string | null;
  private_bath: boolean | null;
  furnished: boolean | null;
  utilities: string | null;
  available_from: string | null;
  min_lease_months: number | null;
  current_roommates: number | null;
  amenities: string[];

  budget_min: number | null;
  budget_max: number | null;
  move_in: string | null;
  lease_months: number | null;

  sleep: string | null;
  cleanliness: number | null;
  noise: string | null;
  guests: string | null;
  smoking: string | null;
  drinking: string | null;
  pets: string | null;
  wfh: string | null;
  cooking: string | null;
  diet: string | null;

  pref_gender: string;
  pref_age_min: number;
  pref_age_max: number;
  dealbreakers: string[];

  email_verified: boolean;
  phone_verified: boolean;
  id_verified: boolean;
  id_verified_at: string | null;
  status: ProfileStatus;
  /** Push notifications for matches/messages (default on). */
  notify_messages?: boolean;
  created_at: string;
  updated_at: string;
}

/** Fields a user may write (mirrors the column GRANTs). */
export type ProfileInput = Omit<
  Profile,
  'email_verified' | 'phone_verified' | 'id_verified' | 'id_verified_at' | 'status' | 'notify_messages' | 'created_at' | 'updated_at'
>;

export interface Photo {
  id: string;
  owner: string;
  kind: 'profile' | 'room';
  storage_path: string;
  position: number;
}

export interface MatchRow {
  match_id: string;
  other_id: string;
  created_at: string;
  ended_at: string | null;
  last_body: string | null;
  last_at: string | null;
  last_sender: string | null;
  unread: number;
}

export interface Message {
  id: number;
  match_id: string;
  sender: string;
  body: string;
  created_at: string;
  read_at: string | null;
}
