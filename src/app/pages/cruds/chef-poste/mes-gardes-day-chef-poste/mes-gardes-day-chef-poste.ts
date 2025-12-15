import { CommonModule, NgClass, NgFor, NgIf } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Component, OnInit, Input, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { GardeDayService, Garde } from '../../../../services/garde-day.service';
import { AuthService } from '../../../../services/auth.service';
import { NotificationService } from '../../../../services/notification.service';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { forkJoin, of, Observable } from 'rxjs';
import { map, catchError, switchMap } from 'rxjs/operators';

type PresenceStatut = 'Prévu' | 'Présent' | 'En retard' | 'Absent' | 'Remplacé' | 'En pause';

interface GardeJour {
  id: string;
  matricule: string;
  nom: string;
  prenom: string;
  grade: string;
  fonctionJour: string;
  heurePrevue: string;
  heureArrivee?: string;
  statut: PresenceStatut;
  commentaire?: string;
}

interface TimelineEntry {
  id: string;
  label: string;
  statut: PresenceStatut;
  heure: string;
  details: string;
}

interface Remplacement {
  id: string;
  titulaire: string;
  remplacant: string;
  raison: string;
  horaire: string;
}

@Component({
  selector: 'app-mes-gardes-day-chef-poste',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIf, NgFor, NgClass, RouterModule],
  templateUrl: './mes-gardes-day-chef-poste.html',
  styleUrl: './mes-gardes-day-chef-poste.css',
})
export class MesGardesDayChefPoste {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private readonly apiUrl = environment.apiUrl;
  
  dateJour = new Date();
  poste = 'Chargement...';
  posteId: number | null = null;
  @Input() hideEdit = false;
  gardes: GardeJour[] = [];
  loading = false;

  timeline: TimelineEntry[] = [];

  remplacements: Remplacement[] = [];

  commentaireJour = '';
  posteValide = false;
  presenceNotifiee = false;
  finGardeNotifiee = false;
  
  // Statut chef de poste
  statutChefPoste: 'Prévu' | 'Présent' | 'En retard' | 'Absent' = 'Prévu';
  heureArriveeChefPoste: string = '';
  loadingChefPoste = false;
  loadingMilitaire: string | null = null;
  
  // Modal imprévu
  showImprevuModal = false;
  loadingImprevu = false;
  imprevuData = {
    type: '',
    description: '',
    urgence: 'normale' as 'normale' | 'elevee' | 'critique',
  };

  // Modal rapport général
  showRapportGeneralModal = false;
  loadingRapportGeneral = false;
  rapportGeneralData = {
    observations: '',
  };

  constructor(private gardeService: GardeDayService, private router: Router) {}

  ngOnInit(): void {
    this.loadData();
  }
  onEdit(item: any) {
    // Navigate to the FormDynamic edit page for this garde
    if (item && item.id) {
      this.router.navigate(['/dashboard', 'garde', 'edit', item.id]);
      return;
    }
    this.showToast('Garde introuvable', 'error');
  }

  private showToast(message: string, type: 'success' | 'error' = 'success') {
    // Minimal feedback while a global toast system exists elsewhere
    // Prefer non-blocking console log in dev, but show a quick alert for visibility
    try {
      // eslint-disable-next-line no-console
      console.log(`[${type}] ${message}`);
    } catch (e) {}
  }

  private loadData() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      console.error('Utilisateur non connecté');
      return;
    }

    this.loading = true;
    
    // Formater la date du jour au format YYYY-MM-DD
    const dateStr = this.dateJour.toISOString().split('T')[0];

    // Récupérer les gardes du jour pour le chef de poste
    let params = new HttpParams()
      .set('dateGarde', dateStr)
      .set('per_page', '100');

    // Récupérer les gardes depuis l'API
    this.http.get<{ data: any[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/gardes`,
      { params }
    ).pipe(
      map((response) => {
        // Filtrer les gardes par chef de poste (via le poste)
        // On récupère d'abord le poste du chef de poste
        return response.data.filter((garde: any) => {
          // Vérifier si le poste de la garde appartient au chef de poste connecté
          // On devra récupérer le poste du chef de poste d'abord
          return true; // Temporaire, on filtrera après avoir récupéré le poste
        });
      }),
      catchError((error) => {
        console.error('Erreur lors de la récupération des gardes:', error);
        return of([]);
      })
    ).subscribe({
      next: (gardesApi: any[]) => {
        // Récupérer le poste du chef de poste
        this.loadPosteInfo(currentUser.id, gardesApi);
      },
      error: (error) => {
        console.error('Erreur lors du chargement des données:', error);
        this.loading = false;
      }
    });
  }

  private loadPosteInfo(chefPosteUserId: number, gardesApi: any[]) {
    // Récupérer tous les postes et filtrer par chefPosteId
    this.http.get<{ data: any[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/postes`,
      { params: new HttpParams().set('per_page', '100') }
    ).pipe(
      map((response) => {
        // Filtrer les postes par chefPosteId
        return response.data.filter((poste: any) => 
          poste.chefPosteId === chefPosteUserId
        );
      }),
      catchError((error) => {
        console.error('Erreur lors de la récupération du poste:', error);
        // Essayer de récupérer le poste depuis les gardes
        if (gardesApi.length > 0) {
          const firstGarde = gardesApi[0];
          if (firstGarde.poste) {
            return of([firstGarde.poste]);
          }
          // Extraire le poste depuis les gardes qui ont le même chefPosteId
          const gardeAvecPoste = gardesApi.find((g: any) => g.poste && g.chefPosteId === chefPosteUserId);
          if (gardeAvecPoste && gardeAvecPoste.poste) {
            return of([gardeAvecPoste.poste]);
          }
        }
        return of([]);
      })
    ).subscribe({
      next: (postes: any[]) => {
        if (postes.length > 0) {
          const posteInfo = postes[0];
          this.poste = posteInfo.nom || 'Poste non défini';
          this.posteId = posteInfo.id;
          
          // Filtrer les gardes pour ce poste
          const gardesDuPoste = gardesApi.filter((garde: any) => 
            garde.posteId === this.posteId || garde.poste?.id === this.posteId
          );
          
          // Charger l'état du chef de poste
          this.loadChefPosteStatut(chefPosteUserId, gardesDuPoste);
          
          // Filtrer les gardes des militaires (exclure la garde du chef de poste lui-même)
          const gardesMilitaires = gardesDuPoste.filter((garde: any) => 
            garde.militaireId !== chefPosteUserId && garde.militaire?.userId !== chefPosteUserId
          );
          
          this.mapGardesToGardeJour(gardesMilitaires);
          this.loadTimeline(gardesDuPoste);
          this.loadRemplacements(gardesDuPoste);
        } else {
          // Si pas de poste trouvé, utiliser toutes les gardes et le premier poste trouvé
          if (gardesApi.length > 0) {
            const firstGarde = gardesApi[0];
            this.poste = firstGarde.posteNom || firstGarde.poste?.nom || 'Poste non défini';
            this.posteId = firstGarde.posteId || firstGarde.poste?.id || null;
            
            // Charger l'état du chef de poste
            this.loadChefPosteStatut(chefPosteUserId, gardesApi);
            
            // Filtrer les gardes des militaires
            const gardesMilitaires = gardesApi.filter((garde: any) => 
              garde.militaireId !== chefPosteUserId && garde.militaire?.userId !== chefPosteUserId
            );
            
            this.mapGardesToGardeJour(gardesMilitaires);
            this.loadTimeline(gardesApi);
            this.loadRemplacements(gardesApi);
          } else {
            this.poste = 'Aucun poste assigné';
            this.gardes = [];
            this.timeline = [];
            this.remplacements = [];
            // Réinitialiser l'état du chef de poste
            this.statutChefPoste = 'Prévu';
            this.heureArriveeChefPoste = '';
            this.presenceNotifiee = false;
            this.finGardeNotifiee = false;
          }
        }
        this.loading = false;
      }
    });
  }

  private loadChefPosteStatut(chefPosteUserId: number, gardesApi: any[]) {
    // Chercher la garde du chef de poste lui-même
    const gardeChefPoste = gardesApi.find((garde: any) => 
      garde.militaireId === chefPosteUserId || garde.militaire?.userId === chefPosteUserId
    );

    if (gardeChefPoste) {
      // Mettre à jour le statut du chef de poste en fonction de sa garde
      const statut = gardeChefPoste.statut || 'Prévu';
      this.statutChefPoste = this.mapStatutToPresenceStatut(statut) as 'Prévu' | 'Présent' | 'En retard' | 'Absent';
      this.heureArriveeChefPoste = gardeChefPoste.heureArrivee || gardeChefPoste.heureDebutEffective || '';
      
      // Si le statut est "Présent" ou "En retard", la présence a été notifiée
      if (this.statutChefPoste === 'Présent' || this.statutChefPoste === 'En retard') {
        this.presenceNotifiee = true;
      }
      
      // Vérifier si la fin de garde a été notifiée (peut être déterminé par un commentaire ou un statut spécifique)
      // Pour l'instant, on peut vérifier si le statut est "Fin de garde validée" ou similaire
      if (statut === 'Fin de garde validée' || gardeChefPoste.observations?.includes('fin de garde')) {
        this.finGardeNotifiee = true;
      }
    } else {
      // Pas de garde trouvée pour le chef de poste, état initial
      this.statutChefPoste = 'Prévu';
      this.heureArriveeChefPoste = '';
      this.presenceNotifiee = false;
      this.finGardeNotifiee = false;
    }
  }

  private mapGardesToGardeJour(gardesApi: any[]) {
    this.gardes = gardesApi.map((garde: any) => ({
        id: String(garde.id || ''),
      matricule: garde.militaireMatricule || garde.militaire?.matricule || '',
      nom: garde.militaireNom || garde.militaire?.nom || '',
      prenom: garde.militairePrenom || garde.militaire?.prenom || '',
      grade: garde.militaireGrade || garde.militaire?.grade || '',
        fonctionJour: garde.fonctionJour || '',
        heurePrevue: garde.heurePrevue || garde.heureDebut || '',
      heureArrivee: garde.heureArrivee || garde.heureDebutEffective,
      statut: this.mapStatutToPresenceStatut(garde.statut),
      commentaire: garde.commentaire || garde.remarques,
    }));
  }

  private mapStatutToPresenceStatut(statut: string): PresenceStatut {
    const statutsMap: Record<string, PresenceStatut> = {
      'Présent': 'Présent',
      'Absent': 'Absent',
      'En retard': 'En retard',
      'Prévu': 'Prévu',
      'Non commencé': 'Prévu',
      'Remplacé': 'Remplacé',
      'Fin de garde validée': 'Présent',
    };
    return statutsMap[statut] || 'Prévu';
  }

  private loadTimeline(gardesApi: any[]) {
    // Construire la timeline à partir des commentaires et des changements de statut
    const timelineEntries: TimelineEntry[] = [];
    
    gardesApi.forEach((garde: any) => {
      // Ajouter les commentaires comme entrées de timeline
      if (garde.commentaires && garde.commentaires.length > 0) {
        garde.commentaires.forEach((comment: any) => {
          timelineEntries.push({
            id: `t-${comment.id}`,
            label: 'Commentaire',
            statut: this.mapStatutToPresenceStatut(garde.statut),
            heure: new Date(comment.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
            details: `${garde.militairePrenom || ''} ${garde.militaireNom || ''}: ${comment.commentaire}`,
          });
        });
      }
      
      // Ajouter les changements de statut
      if (garde.statut && garde.statut !== 'Prévu') {
        timelineEntries.push({
          id: `t-statut-${garde.id}`,
          label: 'Mise à jour statut',
          statut: this.mapStatutToPresenceStatut(garde.statut),
          heure: garde.heureArrivee || garde.heureDebut || '00:00',
          details: `${garde.militairePrenom || ''} ${garde.militaireNom || ''} - Statut: ${garde.statut}`,
        });
      }
    });
    
    // Trier par heure (plus récent en premier)
    this.timeline = timelineEntries
      .sort((a, b) => {
        const timeA = this.parseTime(a.heure);
        const timeB = this.parseTime(b.heure);
        return timeB - timeA;
      })
      .slice(0, 10);
  }

  private loadRemplacements(gardesApi: any[]) {
    // Construire les remplacements à partir des gardes avec statut "Remplacé"
    this.remplacements = gardesApi
      .filter((garde: any) => garde.statut === 'Remplacé' && garde.remplaceParMilitaire)
      .map((garde: any) => ({
        id: `r-${garde.id}`,
        titulaire: `${garde.militairePrenom || ''} ${garde.militaireNom || ''} (${garde.militaireMatricule || ''})`,
        remplacant: garde.remplaceParMilitaire 
          ? `${garde.remplaceParMilitaire.prenom || ''} ${garde.remplaceParMilitaire.nom || ''} (${garde.remplaceParMilitaire.matricule || ''})`
          : 'Non défini',
        raison: garde.commentaire || garde.remarques || 'Remplacement',
        horaire: garde.heureArrivee || garde.heureDebut || '00:00',
      }));
  }

  private parseTime(timeStr: string): number {
    const parts = timeStr.split(':');
    if (parts.length >= 2) {
      return parseInt(parts[0]) * 60 + parseInt(parts[1]);
    }
    return 0;
  }

  get effectifPrevu(): number {
    return this.gardes.length;
  }

  get presentCount(): number {
    return this.gardes.filter((g) => g.statut === 'Présent').length;
  }

  get retardCount(): number {
    return this.gardes.filter((g) => g.statut === 'En retard').length;
  }

  get absentCount(): number {
    return this.gardes.filter((g) => g.statut === 'Absent').length;
  }

  get remplacementCount(): number {
    return this.gardes.filter((g) => g.statut === 'Remplacé').length;
  }

  get etatPoste(): { label: string; tone: 'ok' | 'warning' | 'danger'; message: string } {
    if (this.absentCount >= 2) {
      return { label: 'En alerte', tone: 'danger', message: 'Trop d’absents, effectif critique.' };
    }
    if (this.presentCount + this.remplacementCount >= this.effectifPrevu - 1) {
      return { label: 'Complet', tone: 'ok', message: 'Le poste peut être ouvert.' };
    }
    return { label: 'Incomplet', tone: 'warning', message: 'Il manque des militaires au poste.' };
  }

  confirmPresence(garde: GardeJour) {
    this.gardeService.updateGarde(parseInt(garde.id), { statut: 'Présent' }).subscribe({
      next: (updated: Garde | null) => {
        if (updated) {
          garde.statut = 'Présent';
          garde.heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      this.pushTimeline(`${garde.grade} ${garde.nom} confirmé présent`, 'Présent');
          this.loadData(); // Recharger pour avoir les données à jour
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la confirmation de présence:', err);
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  declareRetard(garde: GardeJour) {
    this.gardeService.updateGarde(parseInt(garde.id), { statut: 'En retard' }).subscribe({
      next: (updated: Garde | null) => {
        if (updated) {
          garde.statut = 'En retard';
          garde.heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      this.pushTimeline(`${garde.grade} ${garde.nom} signalé en retard`, 'En retard');
          this.loadData();
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la déclaration de retard:', err);
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  declareAbsent(garde: GardeJour) {
    this.gardeService.updateGarde(parseInt(garde.id), { statut: 'Absent' }).subscribe({
      next: (updated: Garde | null) => {
        if (updated) {
          garde.statut = 'Absent';
          garde.heureArrivee = undefined;
      this.pushTimeline(`${garde.grade} ${garde.nom} marqué absent`, 'Absent');
          this.loadData();
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la déclaration d\'absence:', err);
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  proposerRemplacement(garde: GardeJour) {
    this.gardeService.updateGarde(parseInt(garde.id), { statut: 'Remplacé' }).subscribe({
      next: (updated: Garde | null) => {
        if (updated) {
          garde.statut = 'Remplacé';
          this.pushTimeline(`Remplacement demandé pour ${garde.nom}`, 'Remplacé');
          this.loadData();
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la proposition de remplacement:', err);
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  validerPoste() {
    this.posteValide = true;
    this.pushTimeline('Poste validé et ouverture confirmée', 'Présent');
    this.showToast('Poste validé avec succès', 'success');
  }

  notifierPresence() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    const message = `Le chef de poste ${(currentUser as any).name || currentUser.email} a pris son poste.\n\n` +
      `Poste: ${this.poste}\n` +
      `Date: ${this.dateJour.toLocaleDateString('fr-FR')}\n` +
      `Heure: ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `État: ${this.etatPoste.label}`;

    this.sendNotificationToAdmins(
      'Présence du chef de poste',
      message,
      'Info'
    ).subscribe({
      next: (count) => {
        this.presenceNotifiee = true;
        this.pushTimeline('Présence notifiée à l\'administrateur', 'Présent');
        this.showToast(`${count} notification(s) envoyée(s) à l'administrateur`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  notifierFinGarde() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    const message = `Le chef de poste ${(currentUser as any).name || currentUser.email} termine sa garde.\n\n` +
      `Poste: ${this.poste}\n` +
      `Date: ${this.dateJour.toLocaleDateString('fr-FR')}\n` +
      `Heure de fin: ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}\n\n` +
      `Bilan de la garde:\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `Retards: ${this.retardCount}\n` +
      `Absents: ${this.absentCount}\n` +
      `Remplacements: ${this.remplacementCount}\n` +
      `État final: ${this.etatPoste.label}\n` +
      (this.commentaireJour ? `\nCommentaire: ${this.commentaireJour}` : '');

    this.sendNotificationToAdmins(
      'Fin de garde - Chef de poste',
      message,
      'Info'
    ).subscribe({
      next: (count) => {
        this.finGardeNotifiee = true;
        this.pushTimeline('Fin de garde notifiée à l\'administrateur', 'Présent');
        this.showToast(`${count} notification(s) envoyée(s) à l'administrateur`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  openImprevuModal() {
    this.imprevuData = {
      type: '',
      description: '',
      urgence: 'normale',
    };
    this.showImprevuModal = true;
  }

  closeImprevuModal() {
    this.showImprevuModal = false;
    this.imprevuData = {
      type: '',
      description: '',
      urgence: 'normale',
    };
  }

  envoyerImprevu() {
    if (!this.imprevuData.type || !this.imprevuData.description) {
      this.showToast('Veuillez remplir tous les champs obligatoires', 'error');
      return;
    }

    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    this.loadingImprevu = true;

    const urgenceLabels: Record<string, string> = {
      'normale': 'Normale',
      'elevee': 'Élevée',
      'critique': 'Critique',
    };

    const message = `IMPRÉVU SIGNALÉ PAR LE CHEF DE POSTE\n\n` +
      `Type: ${this.imprevuData.type}\n` +
      `Urgence: ${urgenceLabels[this.imprevuData.urgence]}\n` +
      `Poste: ${this.poste}\n` +
      `Date: ${this.dateJour.toLocaleDateString('fr-FR')}\n` +
      `Heure: ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}\n\n` +
      `Description:\n${this.imprevuData.description}`;

    const notificationType = this.imprevuData.urgence === 'critique' ? 'Alerte' : 'Info';

    this.sendNotificationToAdmins(
      `Imprévu - ${this.imprevuData.type}`,
      message,
      notificationType
    ).subscribe({
      next: (count) => {
        this.loadingImprevu = false;
        this.closeImprevuModal();
        this.pushTimeline(`Imprévu signalé: ${this.imprevuData.type}`, 'En retard');
        this.showToast(`${count} notification(s) envoyée(s) à l'administrateur`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.loadingImprevu = false;
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  private sendNotificationToAdmins(title: string, message: string, type: 'Info' | 'Alerte' | 'Changement' | 'Rappel'): Observable<number> {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      return of(0);
    }

    // Récupérer tous les admins
    return this.http.get<{ data: any[]; message: string }>(
      `${this.apiUrl}/api/users`,
      { params: new HttpParams().set('role', 'admin').set('per_page', '100') }
    ).pipe(
      catchError((error) => {
        console.error('Erreur lors de la récupération des admins:', error);
        return of({ data: [] });
      }),
      switchMap((response) => {
        const admins = response.data || [];
        if (admins.length === 0) {
          return of(0);
        }

        // Créer une notification pour chaque admin
        const notificationRequests = admins.map((admin: any) => {
          return this.http.post<{ data: any; message: string }>(
            `${this.apiUrl}/api/notifications`,
            {
              militaireId: null,
              recipientId: admin.id,
              recipientType: 'admin',
              senderId: currentUser.id,
              type: type,
              title: title,
              message: message,
            }
          ).pipe(
            catchError((err: any) => {
              console.error(`Erreur lors de la création de notification pour admin ${admin.id}:`, err);
              return of(null);
            })
          );
        });

        // Exécuter toutes les requêtes en parallèle
        return forkJoin(notificationRequests).pipe(
          map((results: any[]) => {
            const successCount = results.filter(r => r !== null).length;
            return successCount;
          }),
          catchError((err: any) => {
            console.error('Erreur lors de l\'envoi des notifications:', err);
            return of(0);
          })
        );
      })
    );
  }

  notifierAdmin() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    const message = `Rapport du poste ${this.poste} - ${this.dateJour.toLocaleDateString('fr-FR')}:\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `Retards: ${this.retardCount}\n` +
      `Absents: ${this.absentCount}\n` +
      `Remplacements: ${this.remplacementCount}\n` +
      `État: ${this.etatPoste.label}\n` +
      (this.commentaireJour ? `Commentaire: ${this.commentaireJour}` : '');

    // Utiliser l'API de notifications pour notifier les admins
    this.http.post<{ message: string; notifications: any[] }>(
      `${this.apiUrl}/api/notifications/notify-chef-admin`,
      {
        militaireId: currentUser.id, // Le chef de poste envoie la notification
        type: 'autre',
        message: message,
        destination: 'Admin central',
      }
    ).subscribe({
      next: (response) => {
        const count = response.notifications?.length || 0;
        this.showToast(`${count} notification(s) envoyée(s) à l'administrateur`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  enregistrerCommentaire() {
    if (!this.commentaireJour.trim()) return;
    
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    const commentaire = `Commentaire Chef de poste - ${new Date().toLocaleDateString('fr-FR')}: ${this.commentaireJour}`;
    
    // Construire le message complet avec les informations du poste
    const message = `Rapport du poste ${this.poste} - ${this.dateJour.toLocaleDateString('fr-FR')}:\n\n` +
      `Commentaire du chef de poste:\n${this.commentaireJour}\n\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `Retards: ${this.retardCount}\n` +
      `Absents: ${this.absentCount}\n` +
      `Remplacements: ${this.remplacementCount}\n` +
      `État: ${this.etatPoste.label}`;

    // Récupérer tous les admins et créer une notification pour chacun
    this.http.get<{ data: any[]; message: string }>(
      `${this.apiUrl}/api/users`,
      { params: new HttpParams().set('role', 'admin').set('per_page', '100') }
    ).pipe(
      catchError((error) => {
        console.error('Erreur lors de la récupération des admins:', error);
        return of({ data: [] });
      })
    ).subscribe({
      next: (response) => {
        const admins = response.data || [];
        
        if (admins.length === 0) {
          // Si pas d'admins trouvés, juste enregistrer le commentaire localement
          this.pushTimeline(commentaire, 'Prévu');
          this.commentaireJour = '';
          this.showToast('Commentaire enregistré (aucun admin trouvé)', 'success');
          return;
        }

        // Créer une notification pour chaque admin
        // On utilise l'API HTTP directement pour créer des notifications avec recipientId et recipientType
        const notificationRequests = admins.map((admin: any) => {
          // Créer la notification directement via l'API avec les champs recipientId et recipientType
          // Note: L'API store nécessite un militaireId, mais on peut essayer d'envoyer recipientId et recipientType
          return this.http.post<{ data: any; message: string }>(
            `${this.apiUrl}/api/notifications`,
            {
              militaireId: null, // Null car c'est pour un admin, pas un militaire
              recipientId: admin.id,
              recipientType: 'admin',
              senderId: currentUser.id,
              type: 'Info',
              title: `Commentaire du chef de poste - ${this.poste}`,
              message: message,
            }
          ).pipe(
            catchError((err: any) => {
              console.error(`Erreur lors de la création de notification pour admin ${admin.id}:`, err);
              // Si l'API ne supporte pas recipientId, essayer avec un militaireId existant
              // On peut utiliser le premier militaire trouvé comme "proxy"
              return of(null);
            })
          );
        });

        forkJoin(notificationRequests).subscribe({
          next: (results: any[]) => {
            const successCount = results.filter(r => r !== null).length;
            
            // Si aucune notification n'a été créée, essayer une approche alternative
            if (successCount === 0) {
              // Utiliser l'API notifyChefAndAdmin comme fallback (nécessite un militaireId)
              // On peut créer une notification manuellement pour chaque admin
              this.createNotificationsForAdmins(admins, message, commentaire);
            } else {
              this.pushTimeline(commentaire, 'Prévu');
              this.commentaireJour = '';
              this.showToast(`Commentaire enregistré. ${successCount} notification(s) envoyée(s) à l'admin`, 'success');
            }
          },
          error: (err: any) => {
            console.error('Erreur lors de l\'envoi des notifications:', err);
            // Essayer l'approche alternative
            this.createNotificationsForAdmins(admins, message, commentaire);
          }
        });
      }
    });
  }

  private createNotificationsForAdmins(admins: any[], message: string, commentaire: string) {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.pushTimeline(commentaire, 'Prévu');
      this.commentaireJour = '';
      this.showToast('Commentaire enregistré', 'success');
      return;
    }

    // Créer des notifications pour chaque admin en utilisant l'API HTTP directement
    // On utilise l'API POST /api/notifications avec recipientId et recipientType
    // Note: L'API backend doit supporter ces champs dans la méthode store
    const notificationRequests = admins.map((admin: any) => {
      return this.http.post<{ data: any; message: string }>(
        `${this.apiUrl}/api/notifications`,
        {
          militaireId: null, // Null car c'est pour un admin, pas un militaire
          recipientId: admin.id,
          recipientType: 'admin',
          senderId: currentUser.id,
          type: 'Info',
          title: `Commentaire du chef de poste - ${this.poste}`,
          message: message,
        }
      ).pipe(
        catchError((err: any) => {
          console.error(`Erreur lors de la création de notification pour admin ${admin.id}:`, err);
          return of(null);
        })
      );
    });

    forkJoin(notificationRequests).subscribe({
      next: (results: any[]) => {
        const successCount = results.filter(r => r !== null).length;
        this.pushTimeline(commentaire, 'Prévu');
        this.commentaireJour = '';
        this.showToast(`Commentaire enregistré. ${successCount} notification(s) envoyée(s) à l'admin`, 'success');
      },
      error: (err: any) => {
        console.error('Erreur lors de l\'envoi des notifications:', err);
        this.pushTimeline(commentaire, 'Prévu');
        this.commentaireJour = '';
        this.showToast('Commentaire enregistré localement', 'success');
      }
    });
  }

  signalerPresenceChefPoste() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    this.loadingChefPoste = true;
    const heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    
    const message = `Le chef de poste ${(currentUser as any).name || currentUser.email} a pris son poste.\n\n` +
      `Poste: ${this.poste}\n` +
      `Date: ${this.dateJour.toLocaleDateString('fr-FR')}\n` +
      `Heure d'arrivée: ${heureArrivee}\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `État: ${this.etatPoste.label}`;

    this.sendNotificationToAdmins(
      'Présence du chef de poste',
      message,
      'Info'
    ).subscribe({
      next: (count) => {
        this.loadingChefPoste = false;
        this.statutChefPoste = 'Présent';
        this.heureArriveeChefPoste = heureArrivee;
        this.presenceNotifiee = true;
        this.showToast(`${count} notification(s) envoyée(s) à l'administrateur`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.loadingChefPoste = false;
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  signalerRetardChefPoste() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    this.loadingChefPoste = true;
    const heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    
    const message = `Le chef de poste ${(currentUser as any).name || currentUser.email} signale un retard.\n\n` +
      `Poste: ${this.poste}\n` +
      `Date: ${this.dateJour.toLocaleDateString('fr-FR')}\n` +
      `Heure d'arrivée: ${heureArrivee}\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `État: ${this.etatPoste.label}`;

    this.sendNotificationToAdmins(
      'Retard du chef de poste',
      message,
      'Alerte'
    ).subscribe({
      next: (count) => {
        this.loadingChefPoste = false;
        this.statutChefPoste = 'En retard';
        this.heureArriveeChefPoste = heureArrivee;
        this.showToast(`${count} notification(s) envoyée(s) à l'administrateur`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.loadingChefPoste = false;
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  signalerAbsenceChefPoste() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    this.loadingChefPoste = true;
    
    const message = `Le chef de poste ${(currentUser as any).name || currentUser.email} signale son absence.\n\n` +
      `Poste: ${this.poste}\n` +
      `Date: ${this.dateJour.toLocaleDateString('fr-FR')}\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `État: ${this.etatPoste.label}\n\n` +
      `⚠️ ATTENTION: Le poste nécessite une intervention administrative.`;

    this.sendNotificationToAdmins(
      'Absence du chef de poste',
      message,
      'Alerte'
    ).subscribe({
      next: (count) => {
        this.loadingChefPoste = false;
        this.statutChefPoste = 'Absent';
        this.heureArriveeChefPoste = '';
        this.showToast(`${count} notification(s) envoyée(s) à l'administrateur`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.loadingChefPoste = false;
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  signalerFinGardeChefPoste() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    this.loadingChefPoste = true;
    const heureFin = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    
    const message = `Le chef de poste ${(currentUser as any).name || currentUser.email} termine sa garde.\n\n` +
      `Poste: ${this.poste}\n` +
      `Date: ${this.dateJour.toLocaleDateString('fr-FR')}\n` +
      `Heure de fin: ${heureFin}\n\n` +
      `Bilan de la garde:\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `Retards: ${this.retardCount}\n` +
      `Absents: ${this.absentCount}\n` +
      `État final: ${this.etatPoste.label}`;

    this.sendNotificationToAdmins(
      'Fin de garde - Chef de poste',
      message,
      'Info'
    ).subscribe({
      next: (count) => {
        this.loadingChefPoste = false;
        this.finGardeNotifiee = true;
        this.showToast(`${count} notification(s) envoyée(s) à l'administrateur`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.loadingChefPoste = false;
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  signalerPresenceMilitaire(garde: GardeJour) {
    this.loadingMilitaire = garde.id;
    const heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    
    this.gardeService.updateGarde(parseInt(garde.id), { 
      statut: 'Présent',
      heureArrivee: heureArrivee
    }).subscribe({
      next: (updated: Garde | null) => {
        if (updated) {
          garde.statut = 'Présent';
          garde.heureArrivee = heureArrivee;
          this.loadingMilitaire = null;
          this.showToast(`Présence de ${garde.prenom} ${garde.nom} enregistrée`, 'success');
          this.loadData();
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la mise à jour:', err);
        this.loadingMilitaire = null;
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  signalerRetardMilitaire(garde: GardeJour) {
    this.loadingMilitaire = garde.id;
    const heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    
    this.gardeService.updateGarde(parseInt(garde.id), { 
      statut: 'En retard',
      heureArrivee: heureArrivee
    }).subscribe({
      next: (updated: Garde | null) => {
        if (updated) {
          garde.statut = 'En retard';
          garde.heureArrivee = heureArrivee;
          this.loadingMilitaire = null;
          this.showToast(`Retard de ${garde.prenom} ${garde.nom} enregistré`, 'success');
          this.loadData();
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la mise à jour:', err);
        this.loadingMilitaire = null;
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  signalerAbsenceMilitaire(garde: GardeJour) {
    this.loadingMilitaire = garde.id;
    
    this.gardeService.updateGarde(parseInt(garde.id), { 
      statut: 'Absent',
      heureArrivee: undefined
    }).subscribe({
      next: (updated: Garde | null) => {
        if (updated) {
          garde.statut = 'Absent';
          garde.heureArrivee = undefined;
          this.loadingMilitaire = null;
          this.showToast(`Absence de ${garde.prenom} ${garde.nom} enregistrée`, 'success');
          this.loadData();
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la mise à jour:', err);
        this.loadingMilitaire = null;
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  updateHeureArrivee(garde: GardeJour) {
    if (!garde.heureArrivee) return;
    
    this.gardeService.updateGarde(parseInt(garde.id), { 
      heureArrivee: garde.heureArrivee
    }).subscribe({
      next: (updated: Garde | null) => {
        if (updated) {
          this.showToast(`Heure d'arrivée de ${garde.prenom} ${garde.nom} mise à jour`, 'success');
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la mise à jour:', err);
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  getStatutChefPosteColor(statut: string): string {
    const colors: Record<string, string> = {
      'Prévu': 'bg-greyLight/20 text-greyLight',
      'Présent': 'bg-[#3BB143]/20 text-[#3BB143]',
      'En retard': 'bg-[#F0AD4E]/20 text-[#F0AD4E]',
      'Absent': 'bg-[#D9534F]/20 text-[#D9534F]',
    };
    return colors[statut] || 'bg-greyLight/20 text-greyLight';
  }

  openRapportGeneralModal() {
    this.rapportGeneralData.observations = this.commentaireJour || '';
    this.showRapportGeneralModal = true;
  }

  closeRapportGeneralModal() {
    this.showRapportGeneralModal = false;
    this.rapportGeneralData.observations = '';
  }

  envoyerRapportGeneral() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté', 'error');
      return;
    }

    this.loadingRapportGeneral = true;

    const message = `RAPPORT GÉNÉRAL DE GARDE\n\n` +
      `Poste: ${this.poste}\n` +
      `Date: ${this.dateJour.toLocaleDateString('fr-FR')}\n` +
      `Chef de poste: ${(currentUser as any).name || currentUser.email}\n\n` +
      `Bilan de la garde:\n` +
      `Effectif prévu: ${this.effectifPrevu}\n` +
      `Présents: ${this.presentCount}\n` +
      `Retards: ${this.retardCount}\n` +
      `Absents: ${this.absentCount}\n` +
      `État final: ${this.etatPoste.label}\n\n` +
      (this.rapportGeneralData.observations ? `Observations:\n${this.rapportGeneralData.observations}` : '');

    this.sendNotificationToAdmins(
      'Rapport général de garde',
      message,
      'Info'
    ).subscribe({
      next: (count) => {
        this.loadingRapportGeneral = false;
        this.closeRapportGeneralModal();
        this.commentaireJour = this.rapportGeneralData.observations;
        this.showToast(`Rapport général envoyé à ${count} administrateur(s)`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi du rapport:', err);
        this.loadingRapportGeneral = false;
        this.showToast('Erreur lors de l\'envoi du rapport', 'error');
      }
    });
  }

  trackByGarde(_: number, garde: GardeJour): string {
    return garde.id;
  }

  trackByTimeline(_: number, item: TimelineEntry): string {
    return item.id;
  }

  trackByRemplacement(_: number, item: Remplacement): string {
    return item.id;
  }

  statutBadge(statut: PresenceStatut): string {
    switch (statut) {
      case 'Présent':
        return 'badge badge-success';
      case 'En retard':
        return 'badge badge-warning';
      case 'Absent':
        return 'badge badge-danger';
      case 'Remplacé':
        return 'badge badge-info';
      case 'En pause':
        return 'badge badge-neutral';
      default:
        return 'badge';
    }
  }

  private pushTimeline(details: string, statut: PresenceStatut) {
    this.timeline = [
      {
        id: `t-${Date.now()}`,
        label: 'Mise à jour',
        statut,
        heure: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        details,
      },
      ...this.timeline,
    ].slice(0, 5);
  }
}
