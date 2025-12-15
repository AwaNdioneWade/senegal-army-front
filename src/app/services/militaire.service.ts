import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { delay, catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface Militaire {
  id: number;
  matricule?: string; // Unique, optionnel car peut être généré automatiquement
  nom: string;
  prenom: string;
  grade?: string;
  // Photo (facultative)
  photo?: string; // URL ou base64
  // Unité ou section d'appartenance
  unite?: string; // Unité ou section d'appartenance
  dateNaissance?: string; // ISO date string (optionnelle)
  email?: string;
  telephone?: string;
  // Affectation
  posteAffectation?: string; // Poste actuel (si affecté)
  chefPosteId?: number; // Chef de Poste supervisant
  // Statut
  actif?: boolean; // Statut du compte : actif / inactif (legacy, garder pour compatibilité)
  statutCompte?: 'actif' | 'inactif'; // Nouveau statut du compte
  statut?: string; // Statut opérationnel : Présent / Absent / En retard / En garde / Non commencé
  // Notes ou remarques (optionnel)
  notes?: string;
}

// Statuts opérationnels possibles pour un militaire (source unique pour l'UI)
export const MILITAIRE_STATUTS: string[] = [
  'Présent',
  'Absent',
  'En retard',
  'En garde',
  'Non commencé',
  'En poste', // Legacy
  'En route', // Legacy
  'Relève effectuée', // Legacy
];

@Injectable({ providedIn: 'root' })
export class MilitaireService {
  private readonly latencyMs = 300;
  // URL de base de l'API backend - ajustez selon votre configuration
  // Les routes auth sont généralement accessibles via /api/auth/...
  private readonly apiUrl = environment.apiUrl; // ou votre URL de production

  constructor(private http: HttpClient) {}

  private store = signal<Militaire[]>([
    {
      id: 1,
      matricule: 'MIL001',
      nom: 'Diop',
      prenom: 'Mamadou',
      grade: 'Caporal',
      photo: undefined,
      unite: '1ère Compagnie',
      dateNaissance: '1990-05-15',
      posteAffectation: 'Chef de section',
      chefPosteId: 101,
      email: 'mamadou.diop@ex.com',
      telephone: '770000001',
      actif: true,
      statutCompte: 'actif',
      statut: 'En garde',
      notes: 'Très ponctuel',
    },
    {
      id: 2,
      matricule: 'MIL002',
      nom: 'Sarr',
      prenom: 'Aminata',
      grade: 'Sergent',
      photo: undefined,
      unite: '2ème Compagnie',
      dateNaissance: '1992-08-22',
      posteAffectation: 'Sentinelle',
      chefPosteId: 102,
      email: 'aminata.sarr@ex.com',
      telephone: '770000002',
      actif: true,
      statutCompte: 'actif',
      statut: 'Présent',
    },
    {
      id: 3,
      matricule: 'MIL003',
      nom: 'Ndiaye',
      prenom: 'Ibrahima',
      grade: 'Caporal-chef',
      photo: undefined,
      unite: '1ère Compagnie',
      dateNaissance: '1988-11-10',
      posteAffectation: 'Chef de section',
      chefPosteId: 101,
      email: 'ibrahima.ndiaye@ex.com',
      telephone: '770000003',
      actif: true,
      statutCompte: 'actif',
      statut: 'Absent',
    },
    {
      id: 4,
      matricule: 'MIL004',
      nom: 'Faye',
      prenom: 'Omar',
      grade: 'Soldat de 1ère classe',
      photo: undefined,
      unite: 'Brigade X',
      dateNaissance: '1995-03-20',
      posteAffectation: 'Chauffeur',
      chefPosteId: undefined,
      email: 'omar.faye@ex.com',
      telephone: '770000004',
      actif: false,
      statutCompte: 'inactif',
      statut: 'Non commencé',
    },
  ]);

  listAll(page: number = 1, perPage: number = 100): Observable<Militaire[]> {
    // Appel à l'API pour récupérer les militaires avec pagination
    // Par défaut, on récupère 100 éléments pour avoir une vue complète côté client
    // Si besoin de pagination serveur, on peut réduire perPage
    return this.http.get<{ data: Militaire[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/militaires`,
      { params: { page: page.toString(), per_page: perPage.toString() } }
    ).pipe(
      map((response) => {
        // Mettre à jour le store local avec les données de l'API
        // Si c'est la première page, remplacer, sinon ajouter
        if (page === 1) {
          this.store.set(response.data);
        } else {
          this.store.set([...this.store(), ...response.data]);
        }
        return response.data;
      }),
      catchError((error) => {
        // En cas d'erreur, retourner le store local (fallback)
        console.error('Erreur lors de la récupération des militaires:', error);
    return of(this.store()).pipe(delay(this.latencyMs));
      })
    );
  }

  /**
   * Récupère un militaire par son ID depuis l'API
   */
  getById(id: number): Observable<Militaire & { posteChef?: any; gardes?: any[] }> {
    return this.http.get<{ 
      data: Militaire; 
      posteChef?: {
        id: number | null;
        estChefPoste: boolean;
        poste: string;
        posteId: number | null;
        dateAffectation: string;
      } | null;
      gardes?: Array<{
        id: number;
        militaireId: number;
        posteId: number | null;
        poste?: { id: number; nom: string; codePoste?: string };
        dateGarde: string;
        heureDebut: string;
        heureFin: string;
        fonctionJour?: string;
        heurePrevue?: string;
        statut: string;
        commentaire?: string;
      }>;
      message: string;
    }>(
      `${this.apiUrl}/api/militaires/${id}`
    ).pipe(
      map((response) => {
        // Ajouter posteChef et gardes aux données du militaire pour faciliter l'accès
        const militaireData = response.data as any;
        if (response.posteChef) {
          militaireData.posteChef = response.posteChef;
        }
        if (response.gardes) {
          militaireData.gardes = response.gardes;
        }
        return militaireData;
      }),
      catchError((error) => {
        console.error('Erreur lors de la récupération du militaire:', error);
        const errorMessage = error.error?.message || error.message || 'Erreur lors de la récupération du militaire';
        return throwError(() => new Error(errorMessage));
      })
    );
  }

  listByChef(chefPosteId: number): Observable<Militaire[]> {
    const res = this.store().filter(m => m.chefPosteId === chefPosteId);
    return of(res).pipe(delay(this.latencyMs));
  }

  listMine(matricule: string): Observable<Militaire | undefined> {
    const res = this.store().find(m => m.matricule?.toUpperCase() === matricule.toUpperCase());
    return of(res).pipe(delay(this.latencyMs));
  }

  create(payload: Omit<Militaire, 'id'> & {
    estChefPoste?: boolean;
    posteChef?: string;
    dateAffectationChef?: string;
    gardes?: Array<{
      posteId: number | null;
      dateGarde: string;
      heureDebut: string;
      heureFin: string;
      fonctionJour?: string | null;
      heurePrevue?: string | null;
      statut?: string;
      commentaire?: string | null;
    }>;
  }): Observable<Militaire> {
    // Préparer les données pour l'API - envoyer tous les champs même s'ils sont null
    const apiPayload: any = {
      nom: payload.nom,
      prenom: payload.prenom,
      grade: payload.grade !== undefined ? payload.grade : null,
      posteAffectation: payload.posteAffectation !== undefined ? payload.posteAffectation : null,
      statutCompte: payload.statutCompte || 'actif',
    };
    
    // Ajouter tous les champs optionnels s'ils sont définis (y compris null)
    if (payload.matricule !== undefined) {
      apiPayload.matricule = payload.matricule;
    }
    if (payload.email !== undefined) {
      apiPayload.email = payload.email;
    }
    if (payload.telephone !== undefined) {
      apiPayload.telephone = payload.telephone;
    }
    if (payload.statut !== undefined) {
      apiPayload.statut = payload.statut;
    }
    if (payload.unite !== undefined) {
      apiPayload.unite = payload.unite;
    }
    if (payload.dateNaissance !== undefined) {
      apiPayload.dateNaissance = payload.dateNaissance;
    }
    if (payload.photo !== undefined) {
      apiPayload.photo = payload.photo;
    }
    if (payload.notes !== undefined) {
      apiPayload.notes = payload.notes;
    }
    if (payload.chefPosteId !== undefined) {
      apiPayload.chefPosteId = typeof payload.chefPosteId === 'string' ? Number(payload.chefPosteId) : payload.chefPosteId;
    }
    
    // Toujours ajouter les champs pour la création d'un chef de poste
    // IMPORTANT: estChefPoste doit être un booléen pur (true/false), pas une chaîne
    apiPayload.estChefPoste = payload.estChefPoste !== undefined ? Boolean(payload.estChefPoste) : false;
    
    // posteChef: envoyer null si vide, sinon la valeur trimée
    if (payload.posteChef !== undefined && payload.posteChef !== null) {
      const trimmed = String(payload.posteChef).trim();
      apiPayload.posteChef = trimmed === '' ? null : trimmed;
    } else {
      apiPayload.posteChef = null;
    }
    
    // dateAffectationChef: envoyer null si vide, sinon la valeur
    if (payload.dateAffectationChef !== undefined && payload.dateAffectationChef !== null) {
      const trimmed = String(payload.dateAffectationChef).trim();
      apiPayload.dateAffectationChef = trimmed === '' ? null : trimmed;
    } else {
      apiPayload.dateAffectationChef = null;
    }
    
    // Ajouter la liste de gardes si fournie
    if (payload.gardes && Array.isArray(payload.gardes) && payload.gardes.length > 0) {
      apiPayload.gardes = payload.gardes;
      console.log('Gardes incluses dans le payload:', payload.gardes);
    }
    
    // Log pour déboguer
    console.log('Payload envoyé au backend:', {
      ...apiPayload,
      estChefPoste: apiPayload.estChefPoste,
      estChefPoste_type: typeof apiPayload.estChefPoste,
      posteChef: apiPayload.posteChef,
      dateAffectationChef: apiPayload.dateAffectationChef,
      gardes: apiPayload.gardes || [],
      nombre_gardes: apiPayload.gardes ? apiPayload.gardes.length : 0,
    });

    // Appel à l'API pour créer le compte militaire
    // Utiliser la nouvelle route POST /api/militaires qui gère la création complète avec notifications
    return this.http.post<{ 
      message: string; 
      data: {
        id: number;
        matricule: string;
        nom: string;
        prenom: string;
        email: string;
      };
      user: {
        id: number;
        matricule: string;
        email: string;
      };
      posteChef?: {
        id: number | null;
        estChefPoste: boolean;
        nom?: string;
        prenom?: string;
        poste: string;
        posteId: number | null;
        dateAffectation: string;
      } | null;
      gardes?: Array<{
        id: number;
        militaireId: number;
        posteId: number | null;
        poste?: { id: number; nom: string; codePoste?: string };
        dateGarde: string;
        heureDebut: string;
        heureFin: string;
        fonctionJour?: string;
        heurePrevue?: string;
        statut: string;
        commentaire?: string;
      }>;
    }>(
      `${this.apiUrl}/api/militaires`,
      apiPayload
    ).pipe(
      map((response) => {
        // Utiliser les données retournées par le backend (qui contient tous les champs)
        const userData = response.data;
        const created: Militaire = {
          id: userData.id,
          matricule: userData.matricule,
          nom: userData.nom,
          prenom: userData.prenom,
          grade: payload.grade,
          posteAffectation: payload.posteAffectation,
          email: userData.email,
          telephone: payload.telephone,
          statutCompte: payload.statutCompte || 'actif',
          statut: payload.statut,
          unite: payload.unite,
          dateNaissance: payload.dateNaissance,
          photo: payload.photo,
          notes: payload.notes,
          chefPosteId: payload.chefPosteId,
          actif: (payload.statutCompte || 'actif') === 'actif',
        };
        
        // Mettre à jour le store local
        this.store.set([created, ...this.store()]);
        
        // Retourner l'objet créé avec les données supplémentaires (posteChef, gardes)
        const result: any = created;
        if (response.posteChef) {
          result.posteChef = response.posteChef;
        }
        if (response.gardes) {
          result.gardes = response.gardes;
        }
        
        return result;
      }),
      catchError((error) => {
        // En cas d'erreur, retourner une erreur descriptive
        const errorMessage = error.error?.message || error.message || 'Erreur lors de la création du compte militaire';
        return throwError(() => new Error(errorMessage));
      })
    );
  }

  update(id: number, partial: Partial<Militaire> & {
    estChefPoste?: boolean;
    posteChef?: string | null;
    dateAffectationChef?: string | null;
    gardes?: Array<{
      posteId: number | null;
      dateGarde: string;
      heureDebut: string;
      heureFin: string;
      fonctionJour?: string | null;
      heurePrevue?: string | null;
      statut?: string;
      commentaire?: string | null;
    }>;
  }): Observable<Militaire & { posteChef?: any; gardes?: any[] }> {
    return this.http.put<{ 
      data: Militaire; 
      message: string;
      posteChef?: {
        id: number | null;
        estChefPoste: boolean;
        poste: string;
        posteId: number | null;
        dateAffectation: string;
      } | null;
      gardes?: Array<{
        id: number;
        militaireId: number;
        posteId: number | null;
        poste?: { id: number; nom: string; codePoste?: string };
        dateGarde: string;
        heureDebut: string;
        heureFin: string;
        fonctionJour?: string;
        heurePrevue?: string;
        statut: string;
        commentaire?: string;
      }>;
    }>(
      `${this.apiUrl}/api/militaires/${id}`,
      partial
    ).pipe(
      map((response) => {
        const updated = response.data as any;
        // Ajouter posteChef et gardes aux données du militaire pour faciliter l'accès
        if (response.posteChef) {
          updated.posteChef = response.posteChef;
        }
        if (response.gardes) {
          updated.gardes = response.gardes;
        }
        // Mettre à jour le store local
    this.store.set(this.store().map(m => (m.id === id ? updated : m)));
        return updated;
      }),
      catchError((error) => {
        console.error('Erreur lors de la mise à jour du militaire:', error);
        return throwError(() => error);
      })
    );
  }

  remove(id: number): Observable<boolean> {
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/api/militaires/${id}`
    ).pipe(
      map(() => {
        // Retirer du store local
        this.store.set(this.store().filter(m => m.id !== id));
        return true;
      }),
      catchError((error) => {
        console.error('Erreur lors de la suppression du militaire:', error);
        return throwError(() => error);
      })
    );
  }

  // Réinitialiser le statut du compte d'un militaire
  resetStatutCompte(id: number, nouveauStatut: 'actif' | 'inactif'): Observable<Militaire> {
    const militaire = this.store().find(m => m.id === id);
    if (!militaire) return throwError(() => new Error('Militaire introuvable'));

    const updated: Militaire = {
      ...militaire,
      statutCompte: nouveauStatut,
      actif: nouveauStatut === 'actif',
    };
    this.store.set(this.store().map(m => (m.id === id ? updated : m)));
    
    return of(updated).pipe(delay(this.latencyMs));
  }

  // Utilitaire
  private nextId(): number {
    const ids = this.store().map(m => m.id);
    return ids.length ? Math.max(...ids) + 1 : 1;
  }
}

