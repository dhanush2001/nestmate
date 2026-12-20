import type { Profile } from '../types';

/**
 * Sample people (clearly fictional). Used by on-device demo mode AND by
 * scripts/gen-seed-sql.ts to load the same people into Supabase, so the web
 * and mobile apps show identical sample data.
 */
type Seed = Partial<Profile> & { id: string; likesYou: boolean; replies: string[] };

const base = {
  occupation: null, organization: null, bio: null, interests: [], rent: null, deposit: null, room_type: null,
  private_bath: null, furnished: null, utilities: null, available_from: null, min_lease_months: null,
  current_roommates: null, amenities: [], budget_min: null, budget_max: null, move_in: null, lease_months: null,
  sleep: null, cleanliness: null, noise: null, guests: null, smoking: null, drinking: null, pets: null,
  wfh: null, cooking: null, diet: null, pref_gender: 'Anyone', pref_age_min: 18, pref_age_max: 99,
  dealbreakers: [], email_verified: true, phone_verified: true, id_verified: false, id_verified_at: null,
  status: 'active' as const, created_at: '2026-10-01T12:00:00Z', updated_at: '2026-11-01T12:00:00Z',
};

function d(daysFromNow: number) {
  const t = new Date(Date.now() + daysFromNow * 86_400_000);
  return t.toISOString().slice(0, 10);
}

export function seedProfiles(): (Profile & { likesYou: boolean; replies: string[] })[] {
  const seeds: Seed[] = [
    { id: 'demo-maya', mode: 'has_room', display_name: 'Maya', age: 24, gender: 'Woman', occupation: 'Student',
      organization: 'Binghamton University', area: 'Vestal', bio: 'PhD student in biomedical engineering. I keep a calm, tidy place and love Sunday meal prep. Looking for someone quiet on weeknights who is up for the occasional movie night.',
      interests: ['Cooking', 'Hiking', 'Movies', 'Coffee'], rent: 725, deposit: 725, room_type: 'Private room', private_bath: false,
      furnished: true, utilities: 'Split', available_from: d(21), min_lease_months: 6, current_roommates: 1,
      amenities: ['In-unit laundry', 'Parking', 'Near bus line', 'Dishwasher'], sleep: 'Early bird', cleanliness: 4, noise: 'Quiet',
      guests: 'Rarely', smoking: 'No', drinking: 'Socially', pets: 'Okay with pets', wfh: 'Hybrid', cooking: 'Daily', diet: 'Vegetarian',
      pref_gender: 'Anyone', pref_age_min: 20, pref_age_max: 35, dealbreakers: ['Smoking'], id_verified: true,
      likesYou: true, replies: ['Hi! Thanks for reaching out 😊', 'The room is still available. Want to do a quick video tour this week?', 'Weeknights after 6 work best for me.'] },
    { id: 'demo-jordan', mode: 'has_room', display_name: 'Jordan', age: 27, gender: 'Man', occupation: 'Working professional',
      organization: 'Lourdes Hospital', area: 'Johnson City', bio: 'ER nurse on rotating shifts, so I sleep at odd hours and value a quiet house. Two-bedroom with a big kitchen and a backyard.',
      interests: ['Fitness', 'Cooking', 'Sports'], rent: 650, deposit: 500, room_type: 'Private room', private_bath: true, furnished: false,
      utilities: 'Included', available_from: d(10), min_lease_months: 12, current_roommates: 1, amenities: ['Parking', 'Storage', 'Air conditioning'],
      sleep: 'Flexible', cleanliness: 4, noise: 'Quiet', guests: 'Sometimes', smoking: 'No', drinking: 'Socially', pets: 'Have pets',
      wfh: 'Rarely', cooking: 'Sometimes', id_verified: true, likesYou: true,
      replies: ['Hey! Glad you liked the place.', 'Heads up: I have a very chill cat named Biscuit 🐈', 'Happy to show you around on Saturday.'] },
    { id: 'demo-priya', mode: 'has_room', display_name: 'Priya', age: 23, gender: 'Woman', occupation: 'Student',
      organization: 'Binghamton University', area: 'Downtown Binghamton', bio: 'CS master’s student. Apartment is a 6-minute walk to the downtown bus hub. I study a lot, play guitar (with headphones!), and keep shared spaces clean.',
      interests: ['Coding', 'Music', 'Board games', 'Coffee'], rent: 610, deposit: 300, room_type: 'Private room', private_bath: false, furnished: true,
      utilities: 'Split', available_from: d(40), min_lease_months: 5, current_roommates: 2, amenities: ['Wi-Fi included', 'Near bus line', 'Near campus'],
      sleep: 'Night owl', cleanliness: 4, noise: 'Moderate', guests: 'Sometimes', smoking: 'No', drinking: 'Never', pets: 'No pets please',
      wfh: 'Mostly home', cooking: 'Daily', diet: 'Vegetarian', pref_gender: 'Women', id_verified: false, likesYou: false, replies: ['Hi!'] },
    { id: 'demo-luis', mode: 'has_room', display_name: 'Luis', age: 29, gender: 'Man', occupation: 'Working professional',
      organization: 'Software engineer, remote', area: 'Endicott', bio: 'Remote engineer with a spare room in a renovated house. Big on board games and weekend hikes.',
      interests: ['Board games', 'Hiking', 'Gaming', 'Coding'], rent: 800, deposit: 800, room_type: 'Private room', private_bath: true, furnished: true,
      utilities: 'Included', available_from: d(5), min_lease_months: 6, current_roommates: 0, amenities: ['In-unit laundry', 'Parking', 'Gym', 'Balcony'],
      sleep: 'Flexible', cleanliness: 3, noise: 'Moderate', guests: 'Sometimes', smoking: 'No', drinking: 'Socially', pets: 'Love pets',
      wfh: 'Mostly home', cooking: 'Sometimes', id_verified: true, likesYou: true,
      replies: ['Yo! Thanks for the like.', 'Room comes furnished with a desk and a queen bed.', 'Want to grab coffee and see the place?'] },
    { id: 'demo-sam', mode: 'has_room', display_name: 'Sam', age: 22, gender: 'Non-binary', occupation: 'Student',
      organization: 'SUNY Broome', area: 'Vestal', bio: 'Art student, plant parent, early riser. Sunny room in a 3-bed house with two other students.',
      interests: ['Art', 'Yoga', 'Photography'], rent: 540, deposit: 270, room_type: 'Shared room', private_bath: false, furnished: false,
      utilities: 'Split', available_from: d(60), min_lease_months: 4, current_roommates: 2, amenities: ['Near campus', 'Pet-friendly building'],
      sleep: 'Early bird', cleanliness: 3, noise: 'Quiet', guests: 'Rarely', smoking: 'No', drinking: 'Never', pets: 'Love pets',
      wfh: 'Hybrid', cooking: 'Sometimes', diet: 'Vegan', id_verified: false, likesYou: false, replies: ['Hello!'] },
    { id: 'demo-ethan', mode: 'has_room', display_name: 'Ethan', age: 31, gender: 'Man', occupation: 'Working professional',
      organization: 'Lockheed Martin', area: 'Owego', bio: 'Engineer, out of the house most days. Looking for a respectful roommate for a quiet townhouse.',
      interests: ['Sports', 'Travel', 'Fitness'], rent: 950, deposit: 950, room_type: 'Entire place', private_bath: true, furnished: false,
      utilities: 'Extra', available_from: d(30), min_lease_months: 12, current_roommates: 0, amenities: ['Parking', 'Air conditioning', 'Dishwasher', 'Storage'],
      sleep: 'Early bird', cleanliness: 5, noise: 'Quiet', guests: 'Rarely', smoking: 'No', drinking: 'Socially', pets: 'No pets please',
      wfh: 'Rarely', cooking: 'Rarely', id_verified: true, likesYou: false, replies: ['Hi there.'] },
    { id: 'demo-aisha', mode: 'needs_room', display_name: 'Aisha', age: 25, gender: 'Woman', occupation: 'Student',
      organization: 'Binghamton University', area: 'Vestal', bio: 'MBA student moving from Chicago in January. Neat, friendly, and usually in the library. Would love to team up with someone to find a 2-bed near campus.',
      interests: ['Reading', 'Cooking', 'Travel', 'Coffee'], budget_min: 550, budget_max: 750, move_in: d(50), lease_months: 12,
      sleep: 'Early bird', cleanliness: 5, noise: 'Quiet', guests: 'Rarely', smoking: 'No', drinking: 'Never', pets: 'Okay with pets',
      wfh: 'Hybrid', cooking: 'Daily', diet: 'Halal', pref_gender: 'Women', id_verified: true, likesYou: true,
      replies: ['Hi! So nice to match 😊', 'Are you looking around Vestal too?', 'We could tour a couple of 2-beds together this weekend.'] },
    { id: 'demo-noah', mode: 'needs_room', display_name: 'Noah', age: 21, gender: 'Man', occupation: 'Student',
      organization: 'Binghamton University', area: 'Downtown Binghamton', bio: 'Junior studying economics. Gym in the mornings, study at night. Clean and low-drama.',
      interests: ['Fitness', 'Gaming', 'Sports', 'Music'], budget_min: 500, budget_max: 700, move_in: d(25), lease_months: 8,
      sleep: 'Night owl', cleanliness: 3, noise: 'Moderate', guests: 'Sometimes', smoking: 'No', drinking: 'Socially', pets: 'Love pets',
      wfh: 'Rarely', cooking: 'Sometimes', id_verified: false, likesYou: true,
      replies: ['Hey! What’s up?', 'I’m pretty flexible on location as long as it’s on a bus line.'] },
    { id: 'demo-chen', mode: 'needs_room', display_name: 'Chen', age: 26, gender: 'Woman', occupation: 'Working professional',
      organization: 'UHS Hospitals', area: 'Johnson City', bio: 'Pharmacist starting a new job in December. Quiet, organized, and I bake way too much bread.',
      interests: ['Cooking', 'Reading', 'Yoga', 'Hiking'], budget_min: 600, budget_max: 900, move_in: d(18), lease_months: 12,
      sleep: 'Early bird', cleanliness: 4, noise: 'Quiet', guests: 'Rarely', smoking: 'No', drinking: 'Socially', pets: 'Okay with pets',
      wfh: 'Rarely', cooking: 'Daily', id_verified: true, likesYou: true,
      replies: ['Hi! Thanks for the match.', 'Your place sounds lovely. Is parking included?', 'Could I see it Thursday evening?'] },
    { id: 'demo-marcus', mode: 'needs_room', display_name: 'Marcus', age: 28, gender: 'Man', occupation: 'Working professional',
      organization: 'Freelance designer', area: 'Endicott', bio: 'Designer working from home most days. Into music production, so I’m looking for a place where I can use headphones and not bother anyone.',
      interests: ['Music', 'Art', 'Gaming', 'Coffee'], budget_min: 600, budget_max: 850, move_in: d(35), lease_months: 6,
      sleep: 'Night owl', cleanliness: 3, noise: 'Moderate', guests: 'Often', smoking: 'Outside only', drinking: 'Socially', pets: 'Have pets',
      wfh: 'Mostly home', cooking: 'Rarely', id_verified: false, likesYou: false, replies: ['Hey.'] },
    { id: 'demo-elena', mode: 'needs_room', display_name: 'Elena', age: 23, gender: 'Woman', occupation: 'Student & working',
      organization: 'Binghamton University', area: 'Vestal', bio: 'Nursing student working part-time at a café. Tidy, friendly, early to bed.',
      interests: ['Coffee', 'Yoga', 'Movies', 'Reading'], budget_min: 450, budget_max: 650, move_in: d(14), lease_months: 10,
      sleep: 'Early bird', cleanliness: 4, noise: 'Quiet', guests: 'Rarely', smoking: 'No', drinking: 'Never', pets: 'Love pets',
      wfh: 'Rarely', cooking: 'Sometimes', id_verified: true, likesYou: true,
      replies: ['Hiii! 👋', 'When would the room be free?', 'I can send you my references from my current landlord.'] },
    { id: 'demo-omar', mode: 'needs_room', display_name: 'Omar', age: 30, gender: 'Man', occupation: 'Working professional',
      organization: 'IBM', area: 'Johnson City', bio: 'Relocating for work. Clean, quiet, and respectful. I cook a lot and am happy to share.',
      interests: ['Cooking', 'Travel', 'Sports', 'Photography'], budget_min: 700, budget_max: 1000, move_in: d(28), lease_months: 12,
      sleep: 'Flexible', cleanliness: 4, noise: 'Quiet', guests: 'Sometimes', smoking: 'No', drinking: 'Never', pets: 'Okay with pets',
      wfh: 'Hybrid', cooking: 'Daily', diet: 'Halal', id_verified: true, likesYou: false, replies: ['Hello!'] },
  ];
  return seeds.map((s) => ({ ...base, ...s }) as Profile & { likesYou: boolean; replies: string[] });
}
