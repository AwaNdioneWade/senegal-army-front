import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { delay, map, catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export type GardeStatut = 'Présent' | 'Absent' | 'En retard' | 'Non commencé';
export type GardeType = 'jour' | 'nuit' | 'weekend';

export interface Garde {
  id: number;
  // Militaire affecté
  militaireId: number;
  militaireNom: string;
  militairePrenom: string;
  militaireMatricule: string;
  militaireGrade?: string;
  // Poste et chef
  posteNom: string;
  posteId?: number;
  chefPosteId?: number;
  chefPosteNom?: string;
  // Date et heures
  dateGarde: string; // ISO date string
  heureDebut: string; // Format "HH:mm"
  heureFin: string; // Format "HH:mm"
  heureDebutEffective?: string; // Heure réelle de début
  heureFinEffective?: string; // Heure réelle de fin
  // Statut et type
  statut: GardeStatut;
  typeGarde?: GardeType;
  // Remarques et incidents
  remarques?: string;
  incidents?: string;
  // Validation
  validePar?: string; // Nom de la personne qui a validé
  valideLe?: string; // ISO date string
  // Commentaire admin (optionnel)
  commentaireAdmin?: string;
  // Liste des commentaires
  commentaires?: CommentaireGarde[];
  // Champs du rapport de fin de garde
  etatGarde?: 'normale' | 'incident_mineur' | 'incident_grave';
  observations?: string;
  signalementIncident?: boolean;
  heureSoumissionRapport?: string;
}

export interface CommentaireGarde {
  id: number;
  gardeId: number;
  userId: number;
  commentaire: string;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: number;
    name: string;
    email: string;
  };
}

// Statuts possibles pour une garde (frontend)
export const GARDE_STATUTS: GardeStatut[] = [
  'Présent',
  'Absent',
  'En retard',
  'Non commencé',
];

// Statuts possibles depuis l'API (backend)
export const GARDE_STATUTS_API = [
  'Prévu',
  'Présent',
  'En retard',
  'Absent',
  'Remplacé',
  'Fin de garde validée',
];

@Injectable({ providedIn: 'root' })
export class GardeService {
  private readonly latencyMs = 300;
  private readonly apiUrl = environment.apiUrl;

  private store = signal<Garde[]>([]);

  constructor(private http: HttpClient) {}

  // Données mockées pour fallback
  private mockData: Garde[] = [
    {
      id: 1,
      militaireId: 1,
      militaireNom: 'Diop',
      militairePrenom: 'Mamadou',
      militaireMatricule: 'MIL001',
      militaireGrade: 'Caporal',
      posteNom: 'Chef de section',
      posteId: 1,
      chefPosteId: 101,
      chefPosteNom: 'Ba Ousmane',
      dateGarde: '2024-01-15',
      heureDebut: '08:00',
      heureFin: '16:00',
      heureDebutEffective: '08:05',
      heureFinEffective: '16:00',
      statut: 'Présent',
      typeGarde: 'jour',
      remarques: 'Garde effectuée normalement',
      validePar: 'Ba Ousmane',
      valideLe: '2024-01-15',
    },
    {
      id: 2,
      militaireId: 2,
      militaireNom: 'Sarr',
      militairePrenom: 'Aminata',
      militaireMatricule: 'MIL002',
      militaireGrade: 'Sergent',
      posteNom: 'Sentinelle',
      posteId: 2,
      chefPosteId: 102,
      chefPosteNom: 'Diallo Fatou',
      dateGarde: '2024-01-15',
      heureDebut: '20:00',
      heureFin: '06:00',
      heureDebutEffective: '20:15',
      heureFinEffective: '06:00',
      statut: 'En retard',
      typeGarde: 'nuit',
      remarques: 'Arrivée en retard de 15 minutes',
      incidents: 'Retard justifié par problème de transport',
      validePar: 'Diallo Fatou',
      valideLe: '2024-01-16',
    },
    {
      id: 3,
      militaireId: 3,
      militaireNom: 'Ndiaye',
      militairePrenom: 'Ibrahima',
      militaireMatricule: 'MIL003',
      militaireGrade: 'Caporal-chef',
      posteNom: 'Chef de section',
      posteId: 1,
      chefPosteId: 101,
      chefPosteNom: 'Ba Ousmane',
      dateGarde: '2024-01-16',
      heureDebut: '08:00',
      heureFin: '16:00',
      statut: 'Absent',
      typeGarde: 'jour',
      remarques: 'Absence non justifiée',
      incidents: 'Militaire absent sans préavis',
    },
    {
      id: 4,
      militaireId: 1,
      militaireNom: 'Diop',
      militairePrenom: 'Mamadou',
      militaireMatricule: 'MIL001',
      militaireGrade: 'Caporal',
      posteNom: 'Chef de section',
      posteId: 1,
      chefPosteId: 101,
      chefPosteNom: 'Ba Ousmane',
      dateGarde: '2024-01-20',
      heureDebut: '08:00',
      heureFin: '16:00',
      statut: 'Non commencé',
      typeGarde: 'jour',
      remarques: 'Garde programmée',
    },
    {
      id: 5,
      militaireId: 2,
      militaireNom: 'Sarr',
      militairePrenom: 'Aminata',
      militaireMatricule: 'MIL002',
      militaireGrade: 'Sergent',
      posteNom: 'Sentinelle',
      posteId: 2,
      chefPosteId: 102,
      chefPosteNom: 'Diallo Fatou',
      dateGarde: '2024-01-21',
      heureDebut: '08:00',
      heureFin: '16:00',
      heureDebutEffective: '08:00',
      heureFinEffective: '16:00',
      statut: 'Présent',
      typeGarde: 'jour',
      remarques: 'Garde effectuée parfaitement',
      validePar: 'Diallo Fatou',
      valideLe: '2024-01-21',
    },
    {
      id: 6,
      militaireId: 1,
      militaireNom: 'Diop',
      militairePrenom: 'Mamadou',
      militaireMatricule: 'MIL001',
      militaireGrade: 'Caporal',
      posteNom: 'Chef de section',
      posteId: 1,
      chefPosteId: 101,
      chefPosteNom: 'Ba Ousmane',
      dateGarde: '2024-01-10',
      heureDebut: '08:00',
      heureFin: '16:00',
      heureDebutEffective: '08:00',
      heureFinEffective: '16:00',
      statut: 'Présent',
      typeGarde: 'jour',
      validePar: 'Ba Ousmane',
      valideLe: '2024-01-10',
    },
  ];

  // Récupérer toutes les gardes depuis l'API
  listAll(): Observable<Garde[]> {
    return this.http.get<{ 
      data: any[]; 
      message: string; 
      pagination?: any;
    }>(
      `${this.apiUrl}/api/gardes`,
      { params: { per_page: '1000' } } // Récupérer toutes les gardes
    ).pipe(
      map((response) => {
        // Transformer les données de l'API au format attendu par le frontend
        const gardes: Garde[] = response.data.map((g: any) => ({
          id: g.id,
          militaireId: g.militaireId,
          militaireNom: g.militaireNom || g.militaire?.nom || '',
          militairePrenom: g.militairePrenom || g.militaire?.prenom || '',
          militaireMatricule: g.militaireMatricule || g.militaire?.matricule || '',
          militaireGrade: g.militaireGrade || g.militaire?.grade,
          posteNom: g.posteNom || g.poste?.nom || '',
          posteId: g.posteId || g.poste?.id,
          chefPosteId: g.chefPosteId,
          chefPosteNom: g.chefPosteNom,
          dateGarde: g.dateGarde,
          heureDebut: g.heureDebut || '',
          heureFin: g.heureFin || '',
          heureDebutEffective: g.heureDebutEffective || g.heureArrivee,
          heureFinEffective: g.heureFinEffective,
          statut: this.mapStatut(g.statut),
          typeGarde: this.determineTypeGarde(g.heureDebut, g.heureFin),
          remarques: g.remarques || g.commentaire,
          incidents: g.incidents,
          validePar: g.validePar,
          valideLe: g.valideLe,
          commentaireAdmin: g.commentaireAdmin,
          commentaires: g.commentaires || [],
          etatGarde: g.etatGarde,
          observations: g.observations,
          signalementIncident: g.signalementIncident,
          heureSoumissionRapport: g.heureSoumissionRapport,
        }));
        
        // Mettre à jour le store local
        this.store.set(gardes);
        return gardes;
      }),
      catchError((error) => {
        console.error('Erreur lors de la récupération des gardes:', error);
        // Fallback vers les données mockées
        return of(this.mockData).pipe(delay(this.latencyMs));
      })
    );
  }

  // Récupérer une garde par ID depuis l'API
  findById(id: number): Observable<Garde | undefined> {
    return this.http.get<{ 
      data: any; 
      message: string;
    }>(
      `${this.apiUrl}/api/gardes/${id}`
    ).pipe(
      map((response) => {
        const g = response.data;
        const garde: Garde = {
          id: g.id,
          militaireId: g.militaireId,
          militaireNom: g.militaireNom || g.militaire?.nom || '',
          militairePrenom: g.militairePrenom || g.militaire?.prenom || '',
          militaireMatricule: g.militaireMatricule || g.militaire?.matricule || '',
          militaireGrade: g.militaireGrade || g.militaire?.grade,
          posteNom: g.posteNom || g.poste?.nom || '',
          posteId: g.posteId || g.poste?.id,
          chefPosteId: g.chefPosteId,
          chefPosteNom: g.chefPosteNom,
          dateGarde: g.dateGarde,
          heureDebut: g.heureDebut || '',
          heureFin: g.heureFin || '',
          heureDebutEffective: g.heureDebutEffective || g.heureArrivee,
          heureFinEffective: g.heureFinEffective,
          statut: this.mapStatut(g.statut),
          typeGarde: this.determineTypeGarde(g.heureDebut, g.heureFin),
          remarques: g.remarques || g.commentaire,
          incidents: g.incidents,
          validePar: g.validePar,
          valideLe: g.valideLe,
          commentaireAdmin: g.commentaireAdmin,
          commentaires: g.commentaires || [],
          etatGarde: g.etatGarde,
          observations: g.observations,
          signalementIncident: g.signalementIncident,
          heureSoumissionRapport: g.heureSoumissionRapport,
        };
        return garde;
      }),
      catchError((error) => {
        console.error('Erreur lors de la récupération de la garde:', error);
        // Fallback vers le store local
        const res = this.store().find(g => g.id === id);
        return of(res).pipe(delay(this.latencyMs));
      })
    );
  }

  // Mapper les statuts de l'API vers les statuts du frontend
  private mapStatut(statut: string): GardeStatut {
    const statutsMap: Record<string, GardeStatut> = {
      'Présent': 'Présent',
      'Absent': 'Absent',
      'En retard': 'En retard',
      'Prévu': 'Non commencé',
      'Non commencé': 'Non commencé',
      'Remplacé': 'Absent',
      'Fin de garde validée': 'Présent',
    };
    return statutsMap[statut] || 'Non commencé';
  }

  // Déterminer le type de garde (jour/nuit/weekend) basé sur les heures
  private determineTypeGarde(heureDebut: string, heureFin: string): GardeType | undefined {
    if (!heureDebut || !heureFin) return undefined;
    
    const debut = parseInt(heureDebut.split(':')[0]);
    const fin = parseInt(heureFin.split(':')[0]);
    
    // Si la garde commence après 18h ou se termine avant 6h, c'est une garde de nuit
    if (debut >= 18 || fin <= 6) {
      return 'nuit';
    }
    
    // Sinon, c'est une garde de jour
    return 'jour';
  }

  // Filtrer par période
  listByPeriod(dateDebut: string, dateFin: string): Observable<Garde[]> {
    const res = this.store().filter(g => {
      return g.dateGarde >= dateDebut && g.dateGarde <= dateFin;
    });
    return of(res).pipe(delay(this.latencyMs));
  }

  // Filtrer par militaire
  listByMilitaire(militaireId: number): Observable<Garde[]> {
    return this.http.get<{ 
      data: any[]; 
      message: string; 
      pagination?: any;
    }>(
      `${this.apiUrl}/api/gardes`,
      { params: { militaireId: militaireId.toString(), per_page: '1000' } }
    ).pipe(
      map((response) => {
        // Transformer les données de l'API au format attendu par le frontend
        const gardes: Garde[] = response.data.map((g: any) => ({
          id: g.id,
          militaireId: g.militaireId,
          militaireNom: g.militaireNom || g.militaire?.nom || '',
          militairePrenom: g.militairePrenom || g.militaire?.prenom || '',
          militaireMatricule: g.militaireMatricule || g.militaire?.matricule || '',
          militaireGrade: g.militaireGrade || g.militaire?.grade,
          posteNom: g.posteNom || g.poste?.nom || '',
          posteId: g.posteId || g.poste?.id,
          chefPosteId: g.chefPosteId,
          chefPosteNom: g.chefPosteNom,
          dateGarde: g.dateGarde,
          heureDebut: g.heureDebut || '',
          heureFin: g.heureFin || '',
          heureDebutEffective: g.heureDebutEffective || g.heureArrivee,
          heureFinEffective: g.heureFinEffective,
          statut: this.mapStatut(g.statut),
          typeGarde: this.determineTypeGarde(g.heureDebut, g.heureFin),
          remarques: g.remarques || g.commentaire,
          incidents: g.incidents,
          validePar: g.validePar,
          valideLe: g.valideLe,
          commentaireAdmin: g.commentaireAdmin,
          commentaires: g.commentaires || [],
          etatGarde: g.etatGarde,
          observations: g.observations,
          signalementIncident: g.signalementIncident,
          heureSoumissionRapport: g.heureSoumissionRapport,
        }));
        
        return gardes;
      }),
      catchError((error) => {
        console.error('Erreur lors de la récupération des gardes du militaire:', error);
        // Fallback vers le store local
        const res = this.store().filter(g => g.militaireId === militaireId);
        return of(res).pipe(delay(this.latencyMs));
      })
    );
  }

  // Filtrer par poste
  listByPoste(posteId: number): Observable<Garde[]> {
    const res = this.store().filter(g => g.posteId === posteId);
    return of(res).pipe(delay(this.latencyMs));
  }

  // Filtrer par chef de poste
  listByChefPoste(chefPosteId: number): Observable<Garde[]> {
    const res = this.store().filter(g => g.chefPosteId === chefPosteId);
    return of(res).pipe(delay(this.latencyMs));
  }

  // Filtrer par statut
  listByStatut(statut: GardeStatut): Observable<Garde[]> {
    const res = this.store().filter(g => g.statut === statut);
    return of(res).pipe(delay(this.latencyMs));
  }

  // Calculer les statistiques
  getStatistiques(gardes: Garde[]): {
    totalGardes: number;
    present: number;
    absent: number;
    enRetard: number;
    nonCommence: number;
    tauxPresence: number;
    tauxRetard: number;
  } {
    const totalGardes = gardes.length;
    const present = gardes.filter(g => g.statut === 'Présent').length;
    const absent = gardes.filter(g => g.statut === 'Absent').length;
    const enRetard = gardes.filter(g => g.statut === 'En retard').length;
    const nonCommence = gardes.filter(g => g.statut === 'Non commencé').length;

    return {
      totalGardes,
      present,
      absent,
      enRetard,
      nonCommence,
      tauxPresence: totalGardes > 0 ? Math.round((present / totalGardes) * 100) : 0,
      tauxRetard: totalGardes > 0 ? Math.round((enRetard / totalGardes) * 100) : 0,
    };
  }

  // Ajouter un commentaire admin (pour corrections)
  addCommentaireAdmin(id: number, commentaire: string): Observable<Garde> {
    const current = this.store().find(g => g.id === id);
    if (!current) {
      return throwError(() => new Error('Garde introuvable'));
    }
    const updated: Garde = {
      ...current,
      commentaireAdmin: commentaire,
    };
    this.store.set(this.store().map(g => (g.id === id ? updated : g)));
    return of(updated).pipe(delay(this.latencyMs));
  }

  // Ajouter un commentaire à une garde
  addCommentaire(gardeId: number, commentaire: string): Observable<CommentaireGarde> {
    return this.http.post<{
      data: CommentaireGarde;
      message: string;
    }>(
      `${this.apiUrl}/api/gardes/${gardeId}/commentaires`,
      { commentaire }
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de l\'ajout du commentaire:', error);
        return throwError(() => new Error(error?.error?.message || 'Erreur lors de l\'ajout du commentaire'));
      })
    );
  }

  // Signaler la fin de garde
  signalerFinGarde(
    gardeId: number, 
    commentaire?: string, 
    heureFinEffective?: string,
    rapport?: {
      etatGarde: 'normale' | 'incident_mineur' | 'incident_grave';
      observations: string;
      signalementIncident: boolean;
    }
  ): Observable<{ id: number; heureFinEffective?: string; statut: string }> {
    return this.http.post<{
      data: { id: number; heureFinEffective?: string; statut: string };
      message: string;
    }>(
      `${this.apiUrl}/api/gardes/${gardeId}/signaler-fin`,
      { 
        commentaire: commentaire || '',
        heureFinEffective: heureFinEffective || undefined,
        rapport: rapport || undefined
      }
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors du signalement de fin de garde:', error);
        return throwError(() => new Error(error?.error?.message || 'Erreur lors du signalement de fin de garde'));
      })
    );
  }

  // Signaler un imprévu
  signalerImprevu(gardeId: number, type: 'quitter' | 'urgence' | 'probleme' | 'autre', commentaire: string): Observable<{ id: number; type: string; typeLabel: string }> {
    return this.http.post<{
      data: { id: number; type: string; typeLabel: string };
      message: string;
    }>(
      `${this.apiUrl}/api/gardes/${gardeId}/signaler-imprevu`,
      { type, commentaire }
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors du signalement d\'imprévu:', error);
        return throwError(() => new Error(error?.error?.message || 'Erreur lors du signalement d\'imprévu'));
      })
    );
  }
}
