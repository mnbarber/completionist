import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { initializeApp } from 'firebase/app';
import {
    GoogleAuthProvider,
    User,
    createUserWithEmailAndPassword,
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
} from 'firebase/auth';
import { firebaseConfig } from '../firebase-config';

@Injectable({ providedIn: 'root' })
export class Auth {
    private fbAuth = getAuth(initializeApp(firebaseConfig));
    async getToken(): Promise<string | null> {
        const user = this.fbAuth.currentUser;
        return user ? user.getIdToken() : null;
    }

    readonly user = signal<User | null>(null);
    readonly ready = signal(false);
    private router = inject(Router);

    // For buttons guests can see but not use (follow, like, add...): sends a guest to
    // the login page, coming back here afterwards, and says whether it did.
    // Use it as: if (this.auth.needLogin()) return;
    needLogin(): boolean {
        if (this.user()) return false;
        void this.router.navigate(['/login'], { queryParams: { next: this.router.url } });
        return true;
    }

    constructor() {
        onAuthStateChanged(this.fbAuth, (user) => {
            this.user.set(user);
            this.ready.set(true);
        });
    }

    signUp(email: string, password: string) {
        return createUserWithEmailAndPassword(this.fbAuth, email, password);
    }
    
    signIn(email: string, password: string) {
        return signInWithEmailAndPassword(this.fbAuth, email, password);
    }

    signInWithGoogle() {
        const provider = new GoogleAuthProvider();
        return signInWithPopup(this.fbAuth, provider);
    }

    signOut() {
        return signOut(this.fbAuth);
    }
}