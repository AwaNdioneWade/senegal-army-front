import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, NgFor, NgIf, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GardeService, Garde, CommentaireGarde } from '../../../../services/garde.service';
import { AuthService } from '../../../../services/auth.service';
import { NotificationService, Notification } from '../../../../services/notification.service';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { forkJoin, of, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Component({
  selector: 'app-rapports-militaires-chef-poste',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIf, NgFor, DatePipe],
  templateUrl: './rapports-militaires.html',
  styleUrl: './rapports-militaires.css',
})
export class RapportsMilitaires implements OnInit {
  rapports: Array<{
    id: number;
    gardeId: number;
    militaireId: number;
    militaireMatricule: string;
    militaireNom: string;
    militairePrenom: string;
    militaireGrade?: string;
    posteNom: string;
    dateGarde: string;
    heureDebut: string;
    heureFin: string;
    statut: string;
    etatGarde?: 'normale' | 'incident_mineur' | 'incident_grave';
    observations?: string;
    signalementIncident?: boolean;
    heureSoumissionRapport?: string;
    commentaires?: CommentaireGarde[];
  }> = [];
  
  // Rapports du chef de poste
  rapportsChefPoste: Array<{
    id: number;
    posteNom: string;
    dateGarde: string;
    heureDebut: string;
    heureFin: string;
    etatGeneral: 'calme' | 'sous_controle' | 'incident';
    observations?: string;
    valide: boolean;
    signePar?: string;
    signeLe?: string;
    militaires: Array<{
      id: number;
      nom: string;
      prenom: string;
      matricule: string;
      present: boolean;
    }>;
    incidents?: string[];
    notificationsEnvoyees?: Array<{
      id: number;
      type: string;
      message: string;
      destinataire: string;
      date: string;
      statut: string;
    }>;
    notificationsRecues?: Array<{
      id: number;
      type: string;
      message: string;
      expediteur: string;
      date: string;
      decision?: 'confirmed' | 'rejected' | null;
      decisionComment?: string;
    }>;
  }> = [];
  
  // Gardes disponibles pour créer un rapport
  gardesDisponibles: Array<{
    id: number;
    dateGarde: string;
    heureDebut: string;
    heureFin: string;
    posteNom: string;
    militaires: Array<{
      id: number;
      nom: string;
      prenom: string;
      matricule: string;
      grade?: string;
      statut: string;
    }>;
  }> = [];
  
  loading = false;
  loadingGardes = false;
  loadingDetails = signal<number | null>(null);
  loadingRapportChefPoste = false;
  
  // Filtres
  filterMilitaire = '';
  filterDateFrom = '';
  filterDateTo = '';
  filterEtat = '';
  filterIncident = '';
  
  // Détails d'un rapport
  selectedRapport: any = null;
  showDetailsModal = false;
  
  // Détails d'un rapport chef de poste
  selectedRapportChefPoste: any = null;
  showDetailsRapportChefPosteModal = false;
  
  // Modal création rapport chef de poste
  showCreateRapportModal = false;
  selectedGardeForRapport: any = null;
  nouveauRapportChefPoste = {
    gardeId: null as number | null,
    posteNom: '',
    dateGarde: '',
    heureDebut: '',
    heureFin: '',
    etatGeneral: 'calme' as 'calme' | 'sous_controle' | 'incident',
    observations: '',
    militaires: [] as Array<{
      id: number;
      nom: string;
      prenom: string;
      matricule: string;
      present: boolean;
    }>,
    incidents: [] as string[],
    nouvelIncident: '',
    notificationsEnvoyees: [] as Array<{
      id: number;
      type: string;
      message: string;
      destinataire: string;
      date: string;
      statut: string;
    }>,
    notificationsRecues: [] as Array<{
      id: number;
      type: string;
      message: string;
      expediteur: string;
      date: string;
      decision?: 'confirmed' | 'rejected' | null;
      decisionComment?: string;
    }>,
  };
  
  loadingNotifications = false;
  
  // Toast
  toastMessage = signal<string | null>(null);
  toastType = signal<'error' | 'success' | 'warning'>('error');

  private gardeService = inject(GardeService);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  ngOnInit(): void {
    this.loadRapports();
    this.loadGardesDisponibles();
    this.loadRapportsChefPoste();
  }

  loadRapports() {
    this.loading = true;
    const currentUser = this.authService.currentUser();
    
    if (!currentUser || !currentUser.id || currentUser.role !== 'chef-poste') {
      console.error('Utilisateur non autorisé ou non connecté');
      this.loading = false;
      return;
    }

    // Récupérer les gardes avec rapports pour le chef de poste
    // Le chef de poste voit les rapports des militaires sous sa supervision
    let params = new HttpParams()
      .set('per_page', '100')
      .set('with_rapport', 'true');

    this.http.get<{ data: any[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/gardes`,
      { params }
    ).subscribe({
      next: (response) => {
        // Filtrer les gardes qui ont un rapport
        const gardesAvecRapport = response.data.filter((garde: any) => 
          garde.etatGarde || garde.observations || garde.signalementIncident
        );

        // Mapper les données
        this.rapports = gardesAvecRapport.map((garde: any) => ({
          id: garde.id,
          gardeId: garde.id,
          militaireId: garde.militaireId,
          militaireMatricule: garde.militaire?.matricule || garde.militaireMatricule || '',
          militaireNom: garde.militaire?.nom || garde.militaireNom || '',
          militairePrenom: garde.militaire?.prenom || garde.militairePrenom || '',
          militaireGrade: garde.militaire?.grade || garde.militaireGrade || '',
          posteNom: garde.poste?.nom || garde.posteNom || 'Non spécifié',
          dateGarde: garde.dateGarde,
          heureDebut: garde.heureDebut,
          heureFin: garde.heureFin,
          statut: garde.statut || 'Prévu',
          etatGarde: garde.etatGarde,
          observations: garde.observations,
          signalementIncident: garde.signalementIncident || false,
          heureSoumissionRapport: garde.heureSoumissionRapport,
          commentaires: garde.commentaires || [],
        }));

        // Trier par date (plus récent en premier)
        this.rapports.sort((a, b) => 
          new Date(b.dateGarde + ' ' + b.heureSoumissionRapport || b.dateGarde).getTime() - 
          new Date(a.dateGarde + ' ' + a.heureSoumissionRapport || a.dateGarde).getTime()
        );

        this.loading = false;
      },
      error: (err) => {
        console.error('Erreur lors du chargement des rapports:', err);
        this.loading = false;
        this.showToast('Erreur lors du chargement des rapports', 'error');
      }
    });
  }

  applyFilters() {
    return this.rapports.filter(r => {
      if (this.filterMilitaire && 
          !`${r.militairePrenom} ${r.militaireNom} ${r.militaireMatricule}`.toLowerCase().includes(this.filterMilitaire.toLowerCase())) {
        return false;
      }
      if (this.filterDateFrom && new Date(r.dateGarde) < new Date(this.filterDateFrom)) {
        return false;
      }
      if (this.filterDateTo && new Date(r.dateGarde) > new Date(this.filterDateTo)) {
        return false;
      }
      if (this.filterEtat && r.etatGarde !== this.filterEtat) {
        return false;
      }
      if (this.filterIncident === 'oui' && !r.signalementIncident) {
        return false;
      }
      if (this.filterIncident === 'non' && r.signalementIncident) {
        return false;
      }
      return true;
    });
  }

  openDetailsModal(rapport: any) {
    this.loadingDetails.set(rapport.gardeId);
    this.selectedRapport = rapport;
    
    // Charger les détails complets de la garde avec commentaires
    this.gardeService.findById(rapport.gardeId).subscribe({
      next: (garde: Garde | undefined) => {
        if (garde) {
          this.selectedRapport = {
            ...rapport,
            commentaires: garde.commentaires || [],
            observations: garde.observations,
            etatGarde: garde.etatGarde,
            signalementIncident: garde.signalementIncident,
          };
        }
        this.loadingDetails.set(null);
        this.showDetailsModal = true;
      },
      error: (err: any) => {
        console.error('Erreur lors du chargement des détails:', err);
        this.loadingDetails.set(null);
        this.showDetailsModal = true; // Afficher quand même avec les données disponibles
      }
    });
  }

  closeDetailsModal() {
    this.showDetailsModal = false;
    this.selectedRapport = null;
  }

  getEtatGardeLabel(etat?: string): string {
    const labels: Record<string, string> = {
      'normale': 'Normale',
      'incident_mineur': 'Incident mineur',
      'incident_grave': 'Incident grave',
    };
    return labels[etat || ''] || 'Non spécifié';
  }

  getEtatGardeColor(etat?: string): string {
    const colors: Record<string, string> = {
      'normale': 'bg-[#3BB143]/20 text-[#3BB143]',
      'incident_mineur': 'bg-[#F0AD4E]/20 text-[#F0AD4E]',
      'incident_grave': 'bg-[#D9534F]/20 text-[#D9534F]',
    };
    return colors[etat || ''] || 'bg-greyLight/20 text-greyLight';
  }

  trackByRapport(_: number, r: any) {
    return r.id;
  }

  loadGardesDisponibles() {
    this.loadingGardes = true;
    const currentUser = this.authService.currentUser();
    
    if (!currentUser || !currentUser.id || currentUser.role !== 'chef-poste') {
      this.loadingGardes = false;
      return;
    }

    // Récupérer les gardes du chef de poste (aujourd'hui et récentes)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dateString = today.toISOString().split('T')[0];

    let params = new HttpParams()
      .set('dateGarde', dateString)
      .set('per_page', '100');

    this.http.get<{ data: any[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/gardes`,
      { params }
    ).subscribe({
      next: (response) => {
        // Grouper les gardes par date et poste
        const gardesParDate: Record<string, any> = {};
        
        response.data.forEach((garde: any) => {
          const key = `${garde.dateGarde}_${garde.poste?.nom || garde.posteNom || 'unknown'}`;
          if (!gardesParDate[key]) {
            gardesParDate[key] = {
              id: garde.id,
              dateGarde: garde.dateGarde,
              heureDebut: garde.heureDebut,
              heureFin: garde.heureFin,
              posteNom: garde.poste?.nom || garde.posteNom || 'Non spécifié',
              militaires: [],
            };
          }
          gardesParDate[key].militaires.push({
            id: garde.militaireId,
            nom: garde.militaire?.nom || garde.militaireNom || '',
            prenom: garde.militaire?.prenom || garde.militairePrenom || '',
            matricule: garde.militaire?.matricule || garde.militaireMatricule || '',
            grade: garde.militaire?.grade || garde.militaireGrade || '',
            statut: garde.statut || 'Prévu',
          });
        });

        this.gardesDisponibles = Object.values(gardesParDate);
        this.loadingGardes = false;
      },
      error: (err: any) => {
        console.error('Erreur lors du chargement des gardes:', err);
        this.loadingGardes = false;
      }
    });
  }

  loadRapportsChefPoste() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) return;

    // TODO: Charger les rapports du chef de poste depuis l'API
    // Pour l'instant, on initialise avec un tableau vide
    this.rapportsChefPoste = [];
  }

  openCreateRapportModal(garde?: any) {
    if (garde) {
      this.selectedGardeForRapport = garde;
      this.nouveauRapportChefPoste = {
        gardeId: garde.id,
        posteNom: garde.posteNom,
        dateGarde: garde.dateGarde,
        heureDebut: garde.heureDebut,
        heureFin: garde.heureFin,
        etatGeneral: 'calme',
        observations: '',
        militaires: garde.militaires.map((m: any) => ({
          id: m.id,
          nom: m.nom,
          prenom: m.prenom,
          matricule: m.matricule,
          present: m.statut === 'Présent' || m.statut === 'Fin de garde validée',
        })),
        incidents: [],
        nouvelIncident: '',
        notificationsEnvoyees: [],
        notificationsRecues: [],
      };
      // Charger les notifications pour cette garde
      this.loadNotificationsForGarde(garde);
    } else {
      this.selectedGardeForRapport = null;
      this.nouveauRapportChefPoste = {
        gardeId: null,
        posteNom: '',
        dateGarde: '',
        heureDebut: '',
        heureFin: '',
        etatGeneral: 'calme',
        observations: '',
        militaires: [],
        incidents: [],
        nouvelIncident: '',
        notificationsEnvoyees: [],
        notificationsRecues: [],
      };
    }
    this.showCreateRapportModal = true;
  }

  closeCreateRapportModal() {
    this.showCreateRapportModal = false;
    this.selectedGardeForRapport = null;
  }

  onGardeSelected(gardeId: number | null) {
    if (!gardeId) {
      this.nouveauRapportChefPoste.posteNom = '';
      this.nouveauRapportChefPoste.dateGarde = '';
      this.nouveauRapportChefPoste.heureDebut = '';
      this.nouveauRapportChefPoste.heureFin = '';
      this.nouveauRapportChefPoste.militaires = [];
      this.nouveauRapportChefPoste.notificationsEnvoyees = [];
      this.nouveauRapportChefPoste.notificationsRecues = [];
      return;
    }
    
    const garde = this.gardesDisponibles.find(g => g.id === gardeId);
    if (garde) {
      this.nouveauRapportChefPoste.posteNom = garde.posteNom;
      this.nouveauRapportChefPoste.dateGarde = garde.dateGarde;
      this.nouveauRapportChefPoste.heureDebut = garde.heureDebut;
      this.nouveauRapportChefPoste.heureFin = garde.heureFin;
      this.nouveauRapportChefPoste.militaires = garde.militaires.map(m => ({
        id: m.id,
        nom: m.nom,
        prenom: m.prenom,
        matricule: m.matricule,
        present: m.statut === 'Présent' || m.statut === 'Fin de garde validée',
      }));
      
      // Charger les notifications liées à cette garde
      this.loadNotificationsForGarde(garde);
    }
  }

  loadNotificationsForGarde(garde: any) {
    this.loadingNotifications = true;
    const currentUser = this.authService.currentUser();
    
    if (!currentUser || !currentUser.id) {
      this.loadingNotifications = false;
      return;
    }

    // Récupérer les notifications envoyées par le chef de poste aux militaires de cette garde
    const militaireIds = garde.militaires.map((m: any) => m.id);
    const notificationsEnvoyees$: Observable<Notification[]> = militaireIds.length > 0
      ? forkJoin(militaireIds.map((militaireId: number) => 
          this.notificationService.getNotifications(militaireId)
        )).pipe(
          map((notificationsArrays) => (notificationsArrays as Notification[][]).flat())
        )
      : of<Notification[]>([]);

    // Récupérer les notifications reçues par le chef de poste
    const notificationsRecues$ = this.notificationService.getAdminNotifications(currentUser.id, 'chef_poste');

    forkJoin({
      envoyees: notificationsEnvoyees$,
      recues: notificationsRecues$
    }).subscribe({
      next: ({ envoyees, recues }) => {
        // Filtrer les notifications envoyées pour cette garde (par date et militaires)
        const dateGarde = new Date(garde.dateGarde);
        const dateGardeStart = new Date(dateGarde);
        dateGardeStart.setHours(0, 0, 0, 0);
        const dateGardeEnd = new Date(dateGarde);
        dateGardeEnd.setHours(23, 59, 59, 999);

        const notificationsEnvoyeesFiltered = envoyees.filter((n: Notification) => {
          // Vérifier si la notification concerne un militaire de cette garde
          if (!n.militaireId || !militaireIds.includes(n.militaireId)) {
            return false;
          }
          // Vérifier que c'est le chef de poste actuel qui a envoyé
          if (n.senderId !== currentUser.id) {
            return false;
          }
          // Filtrer par date de création (même jour que la garde)
          const notifDate = new Date(n.createdAt);
          return notifDate >= dateGardeStart && notifDate <= dateGardeEnd;
        });

        // Filtrer les notifications reçues pour cette garde (par date)
        const notificationsRecuesFiltered = recues.filter((n: Notification) => {
          // Vérifier si la notification concerne un militaire de cette garde
          if (!n.militaireId || !militaireIds.includes(n.militaireId)) {
            return false;
          }
          // Filtrer par date de création (même jour que la garde)
          const notifDate = new Date(n.createdAt);
          return notifDate >= dateGardeStart && notifDate <= dateGardeEnd;
        });

        // Mapper les notifications envoyées
        this.nouveauRapportChefPoste.notificationsEnvoyees = notificationsEnvoyeesFiltered.map((n: Notification) => {
          const militaire = garde.militaires.find((m: any) => m.id === n.militaireId);
          return {
            id: n.id,
            type: this.mapNotificationType(n.type),
            message: n.message,
            destinataire: militaire ? `${militaire.prenom} ${militaire.nom}` : `Militaire ${n.militaireId}`,
            date: n.createdAt,
            statut: n.seen ? 'Lue' : 'Envoyée',
          };
        });

        // Mapper les notifications reçues
        this.nouveauRapportChefPoste.notificationsRecues = notificationsRecuesFiltered.map((n: Notification) => {
          const militaire = garde.militaires.find((m: any) => m.id === n.militaireId);
          return {
            id: n.id,
            type: this.mapNotificationType(n.type),
            message: n.message,
            expediteur: n.senderName || (militaire ? `${militaire.prenom} ${militaire.nom}` : `Militaire ${n.militaireId}`),
            date: n.createdAt,
            decision: n.decision || null,
            decisionComment: n.decisionComment || undefined,
          };
        });

        this.loadingNotifications = false;
      },
      error: (err: any) => {
        console.error('Erreur lors du chargement des notifications:', err);
        this.loadingNotifications = false;
      }
    });
  }

  mapNotificationType(apiType: string): string {
    const mapping: Record<string, string> = {
      'Rappel': 'Rappel',
      'Alerte': 'Retard',
      'Info': 'Instruction',
      'Changement': 'Personnalisé',
    };
    return mapping[apiType] || apiType;
  }

  addIncident() {
    if (this.nouveauRapportChefPoste.nouvelIncident.trim()) {
      this.nouveauRapportChefPoste.incidents.push(this.nouveauRapportChefPoste.nouvelIncident.trim());
      this.nouveauRapportChefPoste.nouvelIncident = '';
    }
  }

  removeIncident(index: number) {
    this.nouveauRapportChefPoste.incidents.splice(index, 1);
  }

  submitRapportChefPoste() {
    if (!this.nouveauRapportChefPoste.gardeId || !this.nouveauRapportChefPoste.posteNom) {
      this.showToast('Veuillez sélectionner une garde', 'warning');
      return;
    }

    this.loadingRapportChefPoste = true;
    const currentUser = this.authService.currentUser();
    
    if (!currentUser || !currentUser.id) {
      this.loadingRapportChefPoste = false;
      return;
    }

    const rapportData = {
      gardeId: this.nouveauRapportChefPoste.gardeId,
      posteNom: this.nouveauRapportChefPoste.posteNom,
      dateGarde: this.nouveauRapportChefPoste.dateGarde,
      heureDebut: this.nouveauRapportChefPoste.heureDebut,
      heureFin: this.nouveauRapportChefPoste.heureFin,
      etatGeneral: this.nouveauRapportChefPoste.etatGeneral,
      observations: this.nouveauRapportChefPoste.observations,
      militaires: this.nouveauRapportChefPoste.militaires,
      incidents: this.nouveauRapportChefPoste.incidents,
      notificationsEnvoyees: this.nouveauRapportChefPoste.notificationsEnvoyees,
      notificationsRecues: this.nouveauRapportChefPoste.notificationsRecues,
      chefPosteId: currentUser.id,
      signePar: `${(currentUser as any).name || currentUser.email || 'Chef de poste'}`,
      signeLe: new Date().toISOString(),
    };

    // TODO: Appel API pour créer le rapport
    // Pour l'instant, on simule la création
    this.http.post<{ data: any; message: string }>(
      `${this.apiUrl}/api/rapports-chef-poste`,
      rapportData
    ).subscribe({
      next: (response) => {
        this.loadingRapportChefPoste = false;
        this.showToast('Rapport créé avec succès', 'success');
        this.closeCreateRapportModal();
        this.loadRapportsChefPoste();
      },
      error: (err: any) => {
        console.error('Erreur lors de la création du rapport:', err);
        this.loadingRapportChefPoste = false;
        this.showToast('Erreur lors de la création du rapport', 'error');
      }
    });
  }

  getEtatGeneralLabel(etat: string): string {
    const labels: Record<string, string> = {
      'calme': 'Calme',
      'sous_controle': 'Sous contrôle',
      'incident': 'Incident',
    };
    return labels[etat] || etat;
  }

  getEtatGeneralColor(etat: string): string {
    const colors: Record<string, string> = {
      'calme': 'bg-[#3BB143]/20 text-[#3BB143]',
      'sous_controle': 'bg-[#F0AD4E]/20 text-[#F0AD4E]',
      'incident': 'bg-[#D9534F]/20 text-[#D9534F]',
    };
    return colors[etat] || 'bg-greyLight/20 text-greyLight';
  }

  countPresents(militaires: Array<{ present: boolean }>): number {
    return militaires.filter(m => m.present).length;
  }

  openDetailsRapportChefPosteModal(rapport: any) {
    this.selectedRapportChefPoste = rapport;
    this.showDetailsRapportChefPosteModal = true;
  }

  closeDetailsRapportChefPosteModal() {
    this.showDetailsRapportChefPosteModal = false;
    this.selectedRapportChefPoste = null;
  }

  private showToast(message: string, type: 'error' | 'success' | 'warning') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 5000);
  }
}
