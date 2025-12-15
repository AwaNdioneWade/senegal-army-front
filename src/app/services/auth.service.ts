import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { delay, map, catchError, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export type UserRole = 'admin' | 'chef-poste' | 'militaire';

export interface AuthUser {
  id: number;
  matricule: string;
  role: UserRole;
  name: string;
  email: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly passwordStrength =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{6,}$/;
  private readonly STORAGE_KEY = 'auth_user';
  private readonly apiUrl = environment.apiUrl;
  currentUser = signal<AuthUser | null>(this.readStoredUser());

  constructor(private http: HttpClient) {}

  login(matricule: string, password: string, remember: boolean): Observable<AuthUser> {
    if (!this.passwordStrength.test(password)) {
      return throwError(() => new Error('Mot de passe invalide'));
    }

    return this.http.post<{
      user: {
        id: number;
        name: string;
        email: string;
        matricule: string;
        role: string;
      };
      token: string;
      message: string;
    }>(
      `${this.apiUrl}/api/login`,
      {
        matricule: matricule.trim().toUpperCase(),
        password: password,
        remember: remember,
      }
    ).pipe(
      map((response) => {
        // Mapper le rôle de l'API vers le type UserRole
        let role: UserRole = 'militaire';
        if (response.user.role === 'admin') {
          role = 'admin';
        } else if (response.user.role === 'chef_poste') {
          role = 'chef-poste';
        } else if (response.user.role === 'militaire') {
          role = 'militaire';
        }

        const user: AuthUser = {
          id: response.user.id,
          matricule: response.user.matricule || '',
          role: role,
          name: response.user.name,
          email: response.user.email,
        };

        if (remember) {
          localStorage.setItem('remember_matricule', user.matricule);
        } else {
          localStorage.removeItem('remember_matricule');
        }

        // Stocker le token et l'utilisateur courant
        if (response.token) {
          localStorage.setItem('auth_token', response.token);
        }
        this.currentUser.set(user);
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(user));

        return user;
      }),
      catchError((error) => {
        // Extraire le message d'erreur en français depuis la réponse API
        let errorMessage = 'Matricule ou mot de passe incorrect';
        
        if (error?.error) {
          // Message d'erreur principal
          if (error.error.message) {
            errorMessage = error.error.message;
          }
          // Erreurs de validation (tableau d'erreurs)
          else if (error.error.errors && error.error.errors.matricule) {
            errorMessage = Array.isArray(error.error.errors.matricule) 
              ? error.error.errors.matricule[0] 
              : error.error.errors.matricule;
          }
          // Erreurs de validation (tableau d'erreurs pour password)
          else if (error.error.errors && error.error.errors.password) {
            errorMessage = Array.isArray(error.error.errors.password) 
              ? error.error.errors.password[0] 
              : error.error.errors.password;
          }
        }
        
        return throwError(() => new Error(errorMessage));
      })
    );
  }

  logout(): Observable<void> {
    const token = localStorage.getItem('auth_token');
    
    // Nettoyer localement d'abord
    this.currentUser.set(null);
    localStorage.removeItem(this.STORAGE_KEY);
    localStorage.removeItem('auth_token');
    localStorage.removeItem('remember_matricule');
    
    // Appeler l'API de déconnexion si un token existe
    if (token) {
      return this.http.post(`${this.apiUrl}/api/logout`, {}).pipe(
        map(() => void 0),
        catchError(() => {
          // Même en cas d'erreur, on a déjà nettoyé localement
          return of(void 0);
        })
      );
    }
    
    return of(void 0);
  }

  // Obtenir le token d'authentification
  getToken(): string | null {
    return localStorage.getItem('auth_token');
  }

  getRole(): UserRole | null {
    return this.currentUser()?.role ?? null;
  }

  private readStoredUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      return raw ? JSON.parse(raw) as AuthUser : null;
    } catch {
      return null;
    }
  }
}

