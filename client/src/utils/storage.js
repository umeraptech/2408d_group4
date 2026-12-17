const TOKEN_KEY = 'ls_access_token';
const USER_KEY = 'ls_user';

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  },
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const userStorage = {
  get: () => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  set: (user) => {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  },
  clear: () => localStorage.removeItem(USER_KEY),
};

export function clearAuthStorage() {
  tokenStorage.clear();
  userStorage.clear();
}
