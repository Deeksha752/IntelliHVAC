import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  demo?: boolean;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signup: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginDemo: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => ({ ok: false }),
  signup: async () => ({ ok: false }),
  loginDemo: () => {},
  logout: () => {},
});

const STORAGE_KEY = 'hvac-energyiq-auth';
const USERS_KEY = 'hvac-energyiq-users';

interface StoredUser extends User {
  password: string;
}

function getStoredUsers(): StoredUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? (JSON.parse(raw) as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function saveStoredUsers(users: StoredUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setUser(JSON.parse(raw) as User);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  const persist = useCallback((u: User | null) => {
    if (u) localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
    else localStorage.removeItem(STORAGE_KEY);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    await new Promise((r) => setTimeout(r, 600));
    const users = getStoredUsers();
    const found = users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!found) return { ok: false, error: 'No account found with this email. Please sign up first.' };
    if (found.password !== password) return { ok: false, error: 'Incorrect password. Please try again.' };
    const { password: _pw, ...safe } = found;
    setUser(safe);
    persist(safe);
    return { ok: true };
  }, [persist]);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    await new Promise((r) => setTimeout(r, 700));
    if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
    const users = getStoredUsers();
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      return { ok: false, error: 'An account with this email already exists. Please log in.' };
    }
    const newUser: StoredUser = {
      id: `user-${Date.now()}`,
      name,
      email,
      password,
      role: 'Building Manager',
    };
    users.push(newUser);
    saveStoredUsers(users);
    const { password: _pw, ...safe } = newUser;
    setUser(safe);
    persist(safe);
    return { ok: true };
  }, [persist]);

  const loginDemo = useCallback(() => {
    const demoUser: User = {
      id: 'demo-user',
      name: 'Building Manager',
      email: 'demo@hvac-energyiq.com',
      role: 'Administrator',
      demo: true,
    };
    setUser(demoUser);
    persist(demoUser);
  }, [persist]);

  const logout = useCallback(() => {
    setUser(null);
    persist(null);
  }, [persist]);

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, loginDemo, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
