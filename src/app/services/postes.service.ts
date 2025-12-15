import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { delay, switchMap, map, catchError } from 'rxjs/operators';
import { MilitaireService } from './militaire.service';
import { environment } from '../../environments/environment';

export type PosteType = 'monovalent' | 'polyvalent';
export type PosteStatut = 'actif' | 'inactif';
export type AffectationStatut = 'en cours' | 'terminée' | 'suspendue';

export interface Poste {
  id: number;
  nom: string;
  codePoste?: string; // PST-001, PST-002, etc.
  description?: string;
  unite?: string; // compagnie, brigade, section
  type: PosteType; // monovalent ou polyvalent
  gradeMinimalRequis?: string; // Grade minimum requis (optionnel)
  statut: PosteStatut; // actif ou inactif
  chefPosteId?: number; // ID du chef de poste assigné
}

export interface AffectationPoste {
  id: number;
  posteId: number;
  militaireId: number;
  dateDebut: string; // ISO date string
  dateFin?: string; // ISO date string (optionnel)
  statutAffectation: AffectationStatut;
}

export interface AffectationPosteWithDetails extends AffectationPoste {
  militaireNom?: string;
  militaireMatricule?: string;
  militairePrenom?: string;
  militaireGrade?: string;
  posteNom?: string;
}

@Injectable({ providedIn: 'root' })
export class PostesService {
  private readonly latencyMs = 300;
  private readonly apiUrl = environment.apiUrl;

  // Store local pour les affectations (temporaire, en attendant l'API)
  private affectationsStore = signal<AffectationPoste[]>([
    {
      id: 1,
      posteId: 1,
      militaireId: 1,
      dateDebut: '2025-01-01',
      statutAffectation: 'en cours',
    },
    {
      id: 2,
      posteId: 2,
      militaireId: 2,
      dateDebut: '2025-01-15',
      statutAffectation: 'en cours',
    },
    {
      id: 3,
      posteId: 2,
      militaireId: 3,
      dateDebut: '2025-01-15',
      statutAffectation: 'en cours',
    },
    {
      id: 4,
      posteId: 3,
      militaireId: 4,
      dateDebut: '2024-12-01',
      dateFin: '2025-01-31',
      statutAffectation: 'terminée',
    },
  ]);

  constructor(
    private readonly militaires: MilitaireService,
    private readonly http: HttpClient
  ) {}

  // ==================== POSTES ====================

  listAll(): Observable<Poste[]> {
    return this.http.get<{ data: Poste[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/postes`
    ).pipe(
      map(response => {
        console.log('Réponse complète de l\'API postes:', response);
        // Gérer différents formats de réponse
        if (Array.isArray(response)) {
          // Si la réponse est directement un tableau
          return response;
        } else if (response && Array.isArray(response.data)) {
          // Si la réponse est dans le format { data: [...], message: "...", pagination: {...} }
          return response.data;
        } else {
          console.warn('Format de réponse inattendu:', response);
          return [];
        }
      }),
      catchError(error => {
        console.error('Erreur lors de la récupération des postes', error);
        return throwError(() => new Error(error.error?.message || 'Erreur lors de la récupération des postes'));
      })
    );
  }

  findById(id: number): Observable<Poste | undefined> {
    return this.http.get<{ data: Poste; message: string }>(
      `${this.apiUrl}/api/postes/${id}`
    ).pipe(
      map(response => response.data),
      catchError(error => {
        if (error.status === 404) {
          return of(undefined);
        }
        console.error('Erreur lors de la récupération du poste', error);
        return throwError(() => new Error(error.error?.message || 'Erreur lors de la récupération du poste'));
      })
    );
  }

  create(payload: Omit<Poste, 'id'> & { affectations?: Array<{ militaireId: number; dateDebut: string; statutAffectation?: string }> }): Observable<Poste> {
    return this.http.post<{ data: Poste; message: string }>(
      `${this.apiUrl}/api/postes`,
      payload
    ).pipe(
      map(response => response.data),
      catchError(error => {
        console.error('Erreur lors de la création du poste', error);
        return throwError(() => new Error(error.error?.message || 'Erreur lors de la création du poste'));
      })
    );
  }

  update(id: number, partial: Partial<Poste>): Observable<Poste> {
    return this.http.put<{ data: Poste; message: string }>(
      `${this.apiUrl}/api/postes/${id}`,
      partial
    ).pipe(
      map(response => response.data),
      catchError(error => {
        console.error('Erreur lors de la mise à jour du poste', error);
        return throwError(() => new Error(error.error?.message || 'Erreur lors de la mise à jour du poste'));
      })
    );
  }

  // Assigner ou changer le chef de poste
  assignerChefPoste(posteId: number, chefPosteId: number | null): Observable<Poste> {
    return this.update(posteId, { chefPosteId: chefPosteId ?? undefined });
  }

  remove(id: number): Observable<boolean> {
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/api/postes/${id}`
    ).pipe(
      map(() => true),
      catchError(error => {
        console.error('Erreur lors de la suppression du poste', error);
        return throwError(() => new Error(error.error?.message || 'Erreur lors de la suppression du poste'));
      })
    );
  }

  // Calculer le nombre de militaires actuellement affectés à un poste
  getMilitairesCount(posteId: number): number {
    // Pour l'instant, utiliser le store local des affectations
    // TODO: Remplacer par un appel API quand l'endpoint sera disponible
    return this.affectationsStore().filter(
      (a: AffectationPoste) => a.posteId === posteId && a.statutAffectation === 'en cours'
    ).length;
  }

  // ==================== AFFECTATIONS ====================

  listAffectationsByPoste(posteId: number): Observable<AffectationPosteWithDetails[]> {
    // Utiliser l'API pour récupérer les affectations
    return this.http.get<{ data: AffectationPosteWithDetails[]; message: string }>(
      `${this.apiUrl}/api/postes/${posteId}/affectations`
    ).pipe(
      map(response => response.data),
      catchError(error => {
        console.error('Erreur lors de la récupération des affectations', error);
        // Fallback sur le store local si l'API échoue
        const affectations = this.affectationsStore().filter((a: AffectationPoste) => a.posteId === posteId);
        return this.findById(posteId).pipe(
          switchMap((poste) => {
            return this.militaires.listAll().pipe(
              map((militairesList) => {
                return affectations.map((aff: AffectationPoste) => {
                  const militaire = militairesList.find(m => m.id === aff.militaireId);
                  return {
                    ...aff,
                    posteNom: poste?.nom,
                    militaireNom: militaire?.nom || '',
                    militairePrenom: militaire?.prenom || '',
                    militaireMatricule: militaire?.matricule || '',
                    militaireGrade: militaire?.grade || '',
                  };
                });
              })
            );
          }),
          catchError(() => of([]))
        );
      })
    );
  }

  createAffectation(payload: Omit<AffectationPoste, 'id'>): Observable<AffectationPoste> {
    // Utiliser l'API pour créer l'affectation
    return this.http.post<{ data: AffectationPosteWithDetails; message: string }>(
      `${this.apiUrl}/api/postes/${payload.posteId}/affectations`,
      {
        militaireId: payload.militaireId,
        dateDebut: payload.dateDebut,
        dateFin: payload.dateFin,
        statutAffectation: payload.statutAffectation || 'en cours',
      }
    ).pipe(
      map(response => ({
        id: response.data.id,
        posteId: response.data.posteId,
        militaireId: response.data.militaireId,
        dateDebut: response.data.dateDebut,
        dateFin: response.data.dateFin,
        statutAffectation: response.data.statutAffectation,
      })),
      catchError(error => {
        console.error('Erreur lors de la création de l\'affectation', error);
        return throwError(() => new Error(error.error?.message || 'Erreur lors de la création de l\'affectation'));
      })
    );
  }

  terminerAffectation(affectationId: number, posteId: number, dateFin?: string): Observable<AffectationPoste> {
    // Utiliser l'API pour terminer l'affectation
    return this.http.post<{ message: string }>(
      `${this.apiUrl}/api/postes/${posteId}/affectations/${affectationId}/terminer`,
      { dateFin: dateFin || new Date().toISOString().split('T')[0] }
    ).pipe(
      switchMap(() => {
        // Recharger les affectations pour obtenir l'état mis à jour
        return this.listAffectationsByPoste(posteId).pipe(
          map(affectations => {
            const updated = affectations.find(a => a.id === affectationId);
            if (!updated) {
              throw new Error('Affectation introuvable après mise à jour');
            }
            return {
              id: updated.id,
              posteId: updated.posteId,
              militaireId: updated.militaireId,
              dateDebut: updated.dateDebut,
              dateFin: updated.dateFin,
              statutAffectation: updated.statutAffectation,
            };
          })
        );
      }),
      catchError(error => {
        console.error('Erreur lors de la clôture de l\'affectation', error);
        return throwError(() => new Error(error.error?.message || 'Erreur lors de la clôture de l\'affectation'));
      })
    );
  }

  suspendreAffectation(affectationId: number): Observable<AffectationPoste> {
    const affectation = this.affectationsStore().find(a => a.id === affectationId);
    if (!affectation) return throwError(() => new Error('Affectation introuvable'));

    const updated: AffectationPoste = {
      ...affectation,
      statutAffectation: 'suspendue',
    };

    this.affectationsStore.set(
      this.affectationsStore().map(a => (a.id === affectationId ? updated : a))
    );
    return of(updated).pipe(delay(this.latencyMs));
  }

  // ==================== UTILITAIRES ====================

  private nextAffectationId(): number {
    const ids = this.affectationsStore().map(a => a.id);
    return ids.length ? Math.max(...ids) + 1 : 1;
  }
}
