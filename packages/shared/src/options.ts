// Allowed values — must match the CHECK constraints in supabase/migrations.
export const GENDERS = ['Woman', 'Man', 'Non-binary', 'Prefer not to say'] as const;
export const OCCUPATIONS = ['Student', 'Working professional', 'Student & working', 'Other'] as const;
export const ROOM_TYPES = ['Private room', 'Shared room', 'Entire place'] as const;
export const UTILITIES = ['Included', 'Split', 'Extra'] as const;
export const SLEEP = ['Early bird', 'Flexible', 'Night owl'] as const;
export const NOISE = ['Quiet', 'Moderate', 'Lively'] as const;
export const GUESTS = ['Rarely', 'Sometimes', 'Often'] as const;
export const SMOKING = ['No', 'Outside only', 'Yes'] as const;
export const DRINKING = ['Never', 'Socially', 'Regularly'] as const;
export const PETS = ['Have pets', 'Love pets', 'Okay with pets', 'No pets please'] as const;
export const WFH = ['Rarely', 'Hybrid', 'Mostly home'] as const;
export const COOKING = ['Rarely', 'Sometimes', 'Daily'] as const;
export const PREF_GENDER = ['Anyone', 'Women', 'Men', 'Non-binary'] as const;
export const DIETS = ['No restrictions', 'Vegetarian', 'Vegan', 'Halal', 'Kosher', 'Other'] as const;

export const AMENITIES = [
  'In-unit laundry', 'Parking', 'Air conditioning', 'Dishwasher', 'Gym', 'Wi-Fi included',
  'Near bus line', 'Near campus', 'Balcony', 'Pet-friendly building', 'Elevator', 'Storage',
] as const;

export const INTERESTS = [
  'Cooking', 'Fitness', 'Gaming', 'Music', 'Movies', 'Reading', 'Hiking', 'Coding',
  'Art', 'Travel', 'Sports', 'Photography', 'Board games', 'Anime', 'Yoga', 'Coffee',
] as const;

export const DEALBREAKERS = [
  'Smoking', 'Pets', 'Frequent guests', 'Late-night noise', 'Messy shared spaces',
] as const;

export const REPORT_REASONS = [
  { value: 'fake_profile', label: 'Fake profile or catfish' },
  { value: 'scam_or_money_request', label: 'Scam or asked for money' },
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'inappropriate_content', label: 'Inappropriate photos or text' },
  { value: 'underage', label: 'Appears to be under 18' },
  { value: 'other', label: 'Something else' },
] as const;
