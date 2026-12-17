import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney, fullName, initials, toInputDate } from './format';
import { clearAuthStorage, tokenStorage, userStorage } from './storage';

describe('formatMoney', () => {
  it('formats with currency and two decimals', () => {
    expect(formatMoney(420)).toBe('$420.00');
    expect(formatMoney(1234.5)).toBe('$1,234.50');
  });
  it('treats non-numeric input as zero', () => {
    expect(formatMoney(undefined)).toBe('$0.00');
    expect(formatMoney('nope')).toBe('$0.00');
  });
});

describe('formatDate / toInputDate', () => {
  it('returns an em dash for missing or invalid dates', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not-a-date')).toBe('—');
    expect(toInputDate('not-a-date')).toBe('');
  });
  it('produces yyyy-mm-dd for date inputs', () => {
    expect(toInputDate('2026-12-10T15:00:00')).toMatch(/^2026-12-10$/);
  });
});

describe('fullName / initials', () => {
  it('joins first and last names', () => {
    expect(fullName({ firstName: 'Ada', lastName: 'Lovelace' })).toBe('Ada Lovelace');
  });
  it('falls back to email, then em dash', () => {
    expect(fullName({ email: 'a@b.com' })).toBe('a@b.com');
    expect(fullName(null)).toBe('—');
  });
  it('derives up to two initials', () => {
    expect(initials('Ada Lovelace Byron')).toBe('AL');
    expect(initials('')).toBe('?');
  });
});

describe('storage helpers', () => {
  it('round-trips the access token', () => {
    tokenStorage.set('tok-123');
    expect(tokenStorage.get()).toBe('tok-123');
    tokenStorage.set(null);
    expect(tokenStorage.get()).toBeNull();
  });
  it('round-trips the user object as JSON', () => {
    const user = { id: '1', role: 'guest' };
    userStorage.set(user);
    expect(userStorage.get()).toEqual(user);
  });
  it('returns null for corrupt stored JSON', () => {
    localStorage.setItem('ls_user', '{broken');
    expect(userStorage.get()).toBeNull();
  });
  it('clears both keys', () => {
    tokenStorage.set('x');
    userStorage.set({ id: '1' });
    clearAuthStorage();
    expect(tokenStorage.get()).toBeNull();
    expect(userStorage.get()).toBeNull();
  });
});
