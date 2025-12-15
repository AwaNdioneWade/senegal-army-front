import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { delay, catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export type ChefPosteGenre = 'H' | 'F';
export type ChefPosteStatut = 'actif' | 'désactivé' | 'en attente';
export type PosteType = 'monovalent' | 'polyvalent';

export interface ChefPoste {
  id: number;
  user_id?: number; // ID de l'utilisateur dans la table users (pour la référence dans militaires.chefPosteId)
  matricule: string; // Unique
  nom: string;
  prenom: string;
  genre?: ChefPosteGenre; // H/F
  dateNaissance?: string; // ISO date string (optionnel)
  telephone?: string; // Numéro de téléphone professionnel
  // Affectation
  poste?: string; // Le poste qu'il dirige
  typePoste?: PosteType; // monovalent ou polyvalent
  dateAffectation?: string; // ISO date string
  quartTravail?: string; // Optionnel (ex: "Jour", "Nuit", "Mixte")
  // Compte utilisateur
  email?: string; // Identifiant = matricule, mais email pour notifications
  statutCompte: ChefPosteStatut; // actif, désactivé, en attente
  // Historique (optionnel, pour affichage)
  nombreMilitaires?: number; // Nombre de militaires sous sa gestion
}

@Injectable({ providedIn: 'root' })
export class ChefsPostesService {
  private readonly latencyMs = 300;
  private readonly apiUrl = environment.apiUrl;

  private store = signal<ChefPoste[]>([]);

  constructor(private http: HttpClient) {}

  listAll(): Observable<ChefPoste[]> {
    // Appel à l'API pour récupérer les chefs de poste
    return this.http.get<{ data: ChefPoste[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/chefs-postes`,
      { params: { per_page: '100' } }
    ).pipe(
      map((response) => {
        // Mettre à jour le store local avec les données de l'API
        this.store.set(response.data);
        return response.data;
      }),
      catchError((error) => {
        // En cas d'erreur, retourner le store local (fallback)
        console.error('Erreur lors de la récupération des chefs de poste:', error);
        return of(this.store()).pipe(delay(this.latencyMs));
      })
    );
  }

  findById(id: number): Observable<ChefPoste | undefined> {
    // Appel à l'API pour récupérer un chef de poste par ID
    return this.http.get<{ data: ChefPoste; message: string }>(
      `${this.apiUrl}/api/chefs-postes/${id}`
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la récupération du chef de poste:', error);
        // Fallback : chercher dans le store local
        const res = this.store().find(c => c.id === id);
        return of(res);
      })
    );
  }

  create(payload: Omit<ChefPoste, 'id'>): Observable<ChefPoste> {
    // Note: La création de chef de poste se fait via la création de militaire avec estChefPoste: true
    // Cette méthode peut être utilisée pour d'autres cas si nécessaire
    return throwError(() => new Error('La création de chef de poste se fait via la création de militaire avec estChefPoste: true'));
  }

  update(id: number, partial: Partial<ChefPoste>): Observable<ChefPoste> {
    const current = this.store().find(c => c.id === id);
    if (!current) return throwError(() => new Error('Chef de poste introuvable'));
    const updated: ChefPoste = { ...current, ...partial };
    this.store.set(this.store().map(c => (c.id === id ? updated : c)));
    return of(updated).pipe(delay(this.latencyMs));
  }

  remove(id: number): Observable<boolean> {
    const exists = this.store().some(c => c.id === id);
    if (!exists) return throwError(() => new Error('Chef de poste introuvable'));
    // Désactivation au lieu de suppression (archivage)
    const current = this.store().find(c => c.id === id);
    if (current) {
      const updated: ChefPoste = { ...current, statutCompte: 'désactivé' };
      this.store.set(this.store().map(c => (c.id === id ? updated : c)));
    }
    return of(true).pipe(delay(this.latencyMs));
  }

  // Réinitialiser le mot de passe (mock - dans un vrai système, cela enverrait un email)
  resetPassword(id: number): Observable<boolean> {
    const exists = this.store().some(c => c.id === id);
    if (!exists) return throwError(() => new Error('Chef de poste introuvable'));
    // Dans un vrai système, on générerait un nouveau mot de passe et on l'enverrait par email
    // Ici, on simule juste le succès
    return of(true).pipe(delay(this.latencyMs));
  }

}


