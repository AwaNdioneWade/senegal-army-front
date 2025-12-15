import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { delay, map, catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface Garde {
  id?: number;
  militaireId: number;
  posteId?: number | null;
  poste?: {
    id: number;
    nom: string;
    codePoste?: string;
    type?: string;
  };
  militaire?: {
    id: number;
    matricule: string;
    nom: string;
    prenom: string;
    grade?: string;
  };
  dateGarde: string; // Format YYYY-MM-DD
  heureDebut: string; // Format HH:MM
  heureFin: string; // Format HH:MM
  fonctionJour?: string;
  heurePrevue?: string; // Format HH:MM
  heureArrivee?: string; // Format HH:MM
  statut: 'Prévu' | 'Présent' | 'En retard' | 'Absent' | 'Remplacé' | 'Fin de garde validée';
  commentaire?: string;
  remplacePar?: number;
  remplaceParMilitaire?: {
    id: number;
    matricule: string;
    nom: string;
    prenom: string;
  };
}

@Injectable({ providedIn: 'root' })
export class GardeDayService {
  private readonly apiUrl = environment.apiUrl;
  
  // Mock data used as fallback
  private gardes = [
    {
      id: 'g1',
      matricule: 'MT-4582',
      nom: 'Ba',
      prenom: 'Serigne',
      grade: 'Sergent',
      fonctionJour: 'Chef d’équipe',
      heurePrevue: '06:00',
      heureArrivee: '05:50',
      statut: 'Présent',
    },
    {
      id: 'g2',
      matricule: 'MT-4721',
      nom: 'Diouf',
      prenom: 'Mouhamed',
      grade: 'Caporal',
      fonctionJour: 'Sentinelle 1',
      heurePrevue: '06:00',
      heureArrivee: '06:12',
      statut: 'En retard',
      commentaire: 'Trafic dense à l’entrée principale',
    },
    {
      id: 'g3',
      matricule: 'MT-4988',
      nom: 'Faye',
      prenom: 'Alioune',
      grade: 'Caporal-chef',
      fonctionJour: 'Sentinelle 2',
      heurePrevue: '06:00',
      statut: 'Absent',
    },
    {
      id: 'g4',
      matricule: 'MT-5123',
      nom: 'Sarr',
      prenom: 'Ibrahima',
      grade: 'Soldat',
      fonctionJour: 'Rondier',
      heurePrevue: '07:30',
      statut: 'Prévu',
    },
    {
      id: 'g5',
      matricule: 'MT-5331',
      nom: 'Ndour',
      prenom: 'Cheikh',
      grade: 'Soldat',
      fonctionJour: 'Renfort',
      heurePrevue: '08:00',
      heureArrivee: '07:55',
      statut: 'Remplacé',
      commentaire: 'Remplace MT-4988 à 08:00',
    },
  ];

  private timeline = [
    {
      id: 't1',
      label: 'Signalement retard',
      statut: 'En retard',
      heure: '06:12',
      details: 'Caporal Diouf arrivé avec 12 min de retard (trafic).',
    },
    {
      id: 't2',
      label: 'Absence constatée',
      statut: 'Absent',
      heure: '06:20',
      details: 'Caporal-chef Faye absent, tentative de contact en cours.',
    },
    {
      id: 't3',
      label: 'Remplacement activé',
      statut: 'Remplacé',
      heure: '07:55',
      details: 'Soldat Ndour affecté comme renfort sur sentinelle 2.',
    },
  ];

  private remplacements = [
    {
      id: 'r1',
      titulaire: 'Caporal-chef Faye (MT-4988)',
      remplacant: 'Soldat Ndour (MT-5331)',
      raison: 'Absence non justifiée',
      horaire: '08:00',
    },
  ];

  private agents = [
    { id: 'a1', prenom: 'Cheikh', nom: 'Ndour', grade: 'Soldat' },
    { id: 'a2', prenom: 'Ibrahima', nom: 'Sarr', grade: 'Soldat' },
    { id: 'a3', prenom: 'Mouhamed', nom: 'Diouf', grade: 'Caporal' },
  ];

  constructor(private http: HttpClient) {}

  getGardes(): Observable<Garde[]> {
    // Appel à l'API pour récupérer les gardes
    return this.http.get<{ data: Garde[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/gardes`,
      { params: { per_page: '100' } }
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la récupération des gardes:', error);
        // Fallback vers les données mockées
        return of(this.gardes as any).pipe(delay(200));
      })
    );
  }

  getTimeline(): Observable<any[]> {
    return of(this.timeline).pipe(delay(150));
  }

  getRemplacements(): Observable<any[]> {
    return of(this.remplacements).pipe(delay(150));
  }

  getAgents(): Observable<any[]> {
    return of(this.agents).pipe(delay(150));
  }

  getGardeById(id: number | string): Observable<Garde | null> {
    // Appel à l'API pour récupérer une garde par ID
    return this.http.get<{ data: Garde; message: string }>(
      `${this.apiUrl}/api/gardes/${id}`
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la récupération de la garde:', error);
        // Fallback vers les données mockées
        const g = this.gardes.find((x) => String(x.id) === String(id)) ?? null;
        return of(g as any).pipe(delay(120));
      })
    );
  }

  createGarde(payload: Omit<Garde, 'id'>): Observable<Garde> {
    // Appel à l'API pour créer une garde
    return this.http.post<{ data: Garde; message: string }>(
      `${this.apiUrl}/api/gardes`,
      payload
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la création de la garde:', error);
        const errorMessage = error.error?.message || error.message || 'Erreur lors de la création de la garde';
        return throwError(() => new Error(errorMessage));
      })
    );
  }

  updateGarde(id: number, payload: Partial<Garde>): Observable<Garde | null> {
    // Appel à l'API pour mettre à jour une garde
    return this.http.put<{ data: Garde; message: string }>(
      `${this.apiUrl}/api/gardes/${id}`,
      payload
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la mise à jour de la garde:', error);
        const errorMessage = error.error?.message || error.message || 'Erreur lors de la mise à jour de la garde';
        return throwError(() => new Error(errorMessage));
      })
    );
  }

  deleteGarde(id: number): Observable<void> {
    // Appel à l'API pour supprimer une garde
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/api/gardes/${id}`
    ).pipe(
      map(() => void 0),
      catchError((error) => {
        console.error('Erreur lors de la suppression de la garde:', error);
        const errorMessage = error.error?.message || error.message || 'Erreur lors de la suppression de la garde';
        return throwError(() => new Error(errorMessage));
      })
    );
  }

  confirmPresence(id: string): Observable<any> {
    const g = this.gardes.find((x) => x.id === id);
    if (g) {
      g.statut = 'Présent';
      g.heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      this.timeline.unshift({ id: `t-${Date.now()}`, label: 'Mise à jour', statut: 'Présent', heure: g.heureArrivee, details: `${g.grade} ${g.nom} confirmé présent` });
    }
    return of(g).pipe(delay(120));
  }

  declareRetard(id: string): Observable<any> {
    const g = this.gardes.find((x) => x.id === id);
    if (g) {
      g.statut = 'En retard';
      g.heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      this.timeline.unshift({ id: `t-${Date.now()}`, label: 'Mise à jour', statut: 'En retard', heure: g.heureArrivee, details: `${g.grade} ${g.nom} signalé en retard` });
    }
    return of(g).pipe(delay(120));
  }

  declareAbsent(id: string): Observable<any> {
    const g = this.gardes.find((x) => x.id === id);
    if (g) {
      g.statut = 'Absent';
      g.heureArrivee = undefined;
      this.timeline.unshift({ id: `t-${Date.now()}`, label: 'Mise à jour', statut: 'Absent', heure: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), details: `${g.grade} ${g.nom} marqué absent` });
    }
    return of(g).pipe(delay(120));
  }

  proposerRemplacement(id: string): Observable<any> {
    const g = this.gardes.find((x) => x.id === id);
    if (g) {
      g.statut = 'Remplacé';
      g.heureArrivee = undefined;
      g.commentaire = 'Remplacement demandé · décision admin en attente';
      const newR = { id: `r-${Date.now()}`, titulaire: `${g.grade} ${g.nom} (${g.matricule})`, remplacant: '— (à définir)', raison: 'Remplacement manual', horaire: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) };
      this.remplacements.unshift(newR);
      this.timeline.unshift({ id: `t-${Date.now()}`, label: 'Mise à jour', statut: 'Remplacé', heure: newR.horaire, details: `Remplacement demandé pour ${g.nom}` });
    }
    return of(g).pipe(delay(150));
  }

  enregistrerCommentaire(comment: string): Observable<boolean> {
    // For mock, just push to timeline
    this.timeline.unshift({ id: `t-${Date.now()}`, label: 'Commentaire', statut: 'Prévu', heure: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), details: comment });
    return of(true).pipe(delay(120));
  }

  reaffecterGarde(id: string, agentId: string): Observable<any> {
    const g = this.gardes.find((x) => x.id === id);
    const agent = this.agents.find((a) => a.id === agentId);
    if (g && agent) {
      g.statut = 'Remplacé';
      g.commentaire = `Réaffecté à ${agent.prenom} ${agent.nom} (${agent.grade})`;
      this.timeline.unshift({ id: `t-${Date.now()}`, label: 'Réaffectation', statut: 'Remplacé', heure: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), details: `Garde réaffectée à ${agent.prenom} ${agent.nom}` });
    }
    return of(g).pipe(delay(150));
  }
}
