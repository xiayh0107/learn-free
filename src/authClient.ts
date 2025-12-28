
import { User } from '../types';

const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

interface Session {
    access_token: string;
    user: User | null;
}

interface AuthResponse {
    user: User;
    session: { access_token: string };
}

class AuthClient {
    private tokenKey = 'labzoon_token';
    private userKey = 'labzoon_user';
    private listeners: ((event: 'SIGNED_IN' | 'SIGNED_OUT', session: Session | null) => void)[] = [];

    constructor() {
        // Check for existing session
        const token = localStorage.getItem(this.tokenKey);
        if (token) {
            // Validate token on startup? For now we just assume valid until 401
        }
    }

    getToken() {
        return localStorage.getItem(this.tokenKey);
    }

    getUser(): User | null {
        const userStr = localStorage.getItem(this.userKey);
        return userStr ? JSON.parse(userStr) : null;
    }

    // Get full session with token and user
    getFullSession(): Session | null {
        const token = this.getToken();
        const user = this.getUser();
        if (!token) return null;
        return { access_token: token, user };
    }

    async signUp(email: string, password: string): Promise<{ data: AuthResponse | null; error: any }> {
        try {
            const res = await fetch(`${API_URL}/auth/signup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            this.setSession(data);
            return { data, error: null };
        } catch (error) {
            return { data: null, error };
        }
    }

    async signIn(email: string, password: string): Promise<{ data: AuthResponse | null; error: any }> {
        try {
            const res = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            this.setSession(data);
            return { data, error: null };
        } catch (error) {
            return { data: null, error };
        }
    }

    async signOut() {
        localStorage.removeItem(this.tokenKey);
        localStorage.removeItem(this.userKey);
        this.notify('SIGNED_OUT', null);
    }

    async getSession() {
        const token = this.getToken();
        const user = this.getUser();
        if (!token) return { data: { session: null }, error: null };

        // Return session with user data
        return {
            data: {
                session: {
                    access_token: token,
                    user
                }
            },
            error: null
        };
    }

    onAuthStateChange(callback: (event: 'SIGNED_IN' | 'SIGNED_OUT', session: Session | null) => void) {
        this.listeners.push(callback);

        // Emit initial state if logged in
        const session = this.getFullSession();
        if (session) {
            // Use setTimeout to avoid react strict mode issues
            setTimeout(() => callback('SIGNED_IN', session), 0);
        }

        return {
            data: {
                subscription: {
                    unsubscribe: () => {
                        this.listeners = this.listeners.filter(l => l !== callback);
                    }
                }
            }
        };
    }

    private setSession(data: AuthResponse) {
        localStorage.setItem(this.tokenKey, data.session.access_token);
        if (data.user) {
            localStorage.setItem(this.userKey, JSON.stringify(data.user));
        }
        // Notify with full session including user
        const fullSession: Session = {
            access_token: data.session.access_token,
            user: data.user
        };
        this.notify('SIGNED_IN', fullSession);
    }

    private notify(event: 'SIGNED_IN' | 'SIGNED_OUT', session: Session | null) {
        this.listeners.forEach(l => l(event, session));
    }
}

export const authClient = new AuthClient();
