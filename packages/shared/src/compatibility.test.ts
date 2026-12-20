import { describe, expect, it } from 'vitest';
import { compatibility, completeness, triggeredDealbreakers, trustLevel } from './compatibility';
import type { Profile } from './types';

const host: Partial<Profile> = {
  mode: 'has_room', area: 'Vestal', rent: 800, available_from: '2027-01-01', room_type: 'Private room',
  sleep: 'Early bird', cleanliness: 4, noise: 'Quiet', guests: 'Rarely', smoking: 'No',
  drinking: 'Socially', pets: 'Okay with pets', interests: ['Cooking', 'Hiking'], dealbreakers: ['Smoking'],
};
const goodSeeker: Partial<Profile> = {
  mode: 'needs_room', area: 'Vestal', budget_max: 900, move_in: '2027-01-05',
  sleep: 'Early bird', cleanliness: 4, noise: 'Quiet', guests: 'Rarely', smoking: 'No',
  drinking: 'Socially', pets: 'Love pets', interests: ['Hiking'],
};
const badSeeker: Partial<Profile> = {
  mode: 'needs_room', area: 'Downtown', budget_max: 500, move_in: '2027-06-01',
  sleep: 'Night owl', cleanliness: 1, noise: 'Lively', guests: 'Often', smoking: 'Yes',
  drinking: 'Regularly', pets: 'Have pets',
};

describe('compatibility', () => {
  it('scores a well-matched pair highly with reasons', () => {
    const c = compatibility(host, goodSeeker);
    expect(c.score).toBeGreaterThan(85);
    expect(c.good).toContain('Rent fits the budget');
    expect(c.good).toContain('Move-in dates line up');
    expect(c.dealbreakers).toHaveLength(0);
  });

  it('scores a poor match low and flags dealbreakers', () => {
    const c = compatibility(host, badSeeker);
    expect(c.score).toBeLessThan(20);
    expect(c.dealbreakers).toContain('Your dealbreaker: Smoking');
    expect(c.concerns).toContain('Rent well over budget');
  });

  it('is symmetric in score for host/seeker', () => {
    expect(compatibility(host, goodSeeker).score).toBe(compatibility(goodSeeker, host).score);
  });

  it('handles missing viewer', () => {
    expect(compatibility(null, host).score).toBe(0);
  });

  it('compares two seekers on budget and dates', () => {
    const c = compatibility(goodSeeker, { ...goodSeeker });
    expect(c.good).toContain('Similar budgets');
    expect(c.good).toContain('Similar move-in dates');
  });
});

describe('helpers', () => {
  it('detects dealbreakers', () => {
    expect(triggeredDealbreakers({ dealbreakers: ['Pets', 'Late-night noise'] }, { pets: 'Have pets', sleep: 'Night owl' }))
      .toEqual(['Pets', 'Late-night noise']);
  });
  it('computes completeness', () => {
    expect(completeness({ mode: 'needs_room' })).toBe(0);
    expect(completeness(host)).toBeGreaterThan(40);
  });
  it('computes trust level', () => {
    expect(trustLevel({ email_verified: true, phone_verified: true, id_verified: true })).toBe('id_verified');
    expect(trustLevel({ email_verified: true, phone_verified: false, id_verified: true })).toBe('unverified');
  });
});
