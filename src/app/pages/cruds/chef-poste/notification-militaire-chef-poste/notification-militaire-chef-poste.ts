import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GardeDayService, Garde } from '../../../../services/garde-day.service';
import { AuthService } from '../../../../services/auth.service';
import { NotificationService } from '../../../../services/notification.service';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';

type NotificationType = 'Rappel' | 'Retard' | 'Absence' | 'Instruction' | 'Fin de garde' | 'Personnalisé';

@Component({
  selector: 'app-notifications-chef-poste',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIf, NgFor],
  templateUrl: './notification-militaire-chef-poste.html',
  styleUrl: './notification-militaire-chef-poste.css',
})
export class NotificationMilitaireChefPoste implements OnInit {
  gardes: any[] = [];
  loading = false;
  loadingNotifications = false;

  // Notification modal state
  showModal = false;
  modalGarde: any = null;
  notifType: NotificationType = 'Rappel';
  notifMessage = '';
  loadingSendNotification = false;

  // history stored locally for now
  notifications: Array<{
    id: string;
    date: string;
    recipientId: string;
    recipientName: string;
    type: NotificationType;
    message: string;
    status: 'Envoyée' | 'Reçue' | 'Lue';
    decision?: 'confirmed' | 'rejected' | null;
    decisionAt?: string | null;
    decisionComment?: string | null;
    notificationId?: number; // ID réel pour les appels API
    isReceived?: boolean; // true si c'est une notification reçue par le chef de poste
  }> = [];

  // filters
  filterMilitaire = '';
  filterType: string = '';
  filterFrom: string = '';
  filterTo: string = '';

  // Modals pour confirmer/rejeter
  showConfirmModal = false;
  showRejectModal = false;
  selectedNotification: any = null;
  confirmComment = '';
  rejectComment = '';
  loadingDecision = false;

  // Toast
  toastMessage = signal<string | null>(null);
  toastType = signal<'error' | 'success' | 'warning'>('error');

  private gardeService = inject(GardeDayService);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  constructor() {}

  ngOnInit(): void {
    this.loadGardes();
    // loadNotifications() sera appelé après le chargement des gardes
  }

  loadGardes() {
    this.loading = true;
    const currentUser = this.authService.currentUser();
    
    if (!currentUser || !currentUser.id || currentUser.role !== 'chef-poste') {
      console.error('Utilisateur non autorisé ou non connecté');
      this.loading = false;
      return;
    }

    // Récupérer les gardes du chef de poste pour aujourd'hui
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dateString = today.toISOString().split('T')[0]; // YYYY-MM-DD

    // Récupérer les gardes depuis l'API avec filtrage par date
    let params = new HttpParams()
      .set('dateGarde', dateString)
      .set('per_page', '100');

    this.http.get<{ data: any[]; message: string; pagination?: any }>(
      `${this.apiUrl}/api/gardes`,
      { params }
    ).subscribe({
      next: (response) => {
        // Mapper les données de l'API vers le format attendu par le template
        this.gardes = response.data.map((garde: any) => ({
          id: garde.id,
          matricule: garde.militaireMatricule || garde.militaire?.matricule || '',
          nom: garde.militaireNom || garde.militaire?.nom || '',
          prenom: garde.militairePrenom || garde.militaire?.prenom || '',
          grade: garde.militaireGrade || garde.militaire?.grade || '',
          statut: garde.statut || 'Prévu',
          fonctionJour: garde.fonctionJour || null,
          militaireId: garde.militaireId,
          posteId: garde.posteId,
          dateGarde: garde.dateGarde,
          heureDebut: garde.heureDebut,
          heurePrevue: garde.heurePrevue,
        }));
        this.loading = false;
        // Charger les notifications après avoir chargé les gardes
        this.loadNotifications();
      },
      error: (err) => {
        console.error('Erreur lors du chargement des gardes:', err);
        this.loading = false;
      }
    });
  }

  loadNotifications() {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) return;
    
    this.loadingNotifications = true;

    // Récupérer les notifications reçues par le chef de poste (où il est destinataire)
    const notificationsRecues$ = this.notificationService.getAdminNotifications(currentUser.id, 'chef_poste');
    
    // Récupérer les notifications pour tous les militaires du jour (notifications envoyées)
    const militaireIds = this.gardes.map(g => g.militaireId).filter(id => id);
    const notificationsEnvoyees$ = militaireIds.length > 0
      ? forkJoin(militaireIds.map(militaireId => 
          this.notificationService.getNotifications(militaireId)
        )).pipe(
          map((notificationsArrays) => notificationsArrays.flat())
        )
      : of([]);

    // Combiner les deux sources de notifications
    forkJoin({
      recues: notificationsRecues$,
      envoyees: notificationsEnvoyees$
    }).subscribe({
      next: ({ recues, envoyees }) => {
        // Mapper les notifications reçues (où le chef de poste est destinataire)
        const notificationsRecuesMapped = recues.map((n: any) => {
          // Trouver le militaire expéditeur
          const senderName = n.senderName || `Militaire ${n.militaireId || n.senderId || 'Inconnu'}`;
          
          return {
            id: n.id.toString(),
            date: n.createdAt,
            recipientId: currentUser.id.toString(),
            recipientName: senderName, // Le militaire qui a envoyé
            type: this.mapNotificationType(n.type),
            message: n.message,
            status: n.seen ? 'Lue' : 'Envoyée' as 'Envoyée' | 'Reçue' | 'Lue',
            decision: n.decision || null,
            decisionAt: n.decisionAt || null,
            decisionComment: n.decisionComment || null,
            notificationId: n.id,
            isReceived: true, // Marquer comme notification reçue
          };
        });

        // Mapper les notifications envoyées (aux militaires)
        const notificationsEnvoyeesMapped = envoyees.map((n: any) => {
          const garde = this.gardes.find(g => g.militaireId === n.militaireId);
          const recipientName = garde 
            ? `${garde.prenom} ${garde.nom}` 
            : `Militaire ${n.militaireId}`;

          return {
            id: n.id.toString(),
            date: n.createdAt,
            recipientId: n.militaireId?.toString() || '',
            recipientName: recipientName,
            type: this.mapNotificationType(n.type),
            message: n.message,
            status: n.seen ? 'Lue' : 'Envoyée' as 'Envoyée' | 'Reçue' | 'Lue',
            decision: n.decision || null,
            decisionAt: n.decisionAt || null,
            decisionComment: n.decisionComment || null,
            notificationId: n.id,
            isReceived: false, // Notification envoyée
          };
        });

        // Combiner et trier toutes les notifications
        this.notifications = [...notificationsRecuesMapped, ...notificationsEnvoyeesMapped]
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        this.loadingNotifications = false;
      },
      error: (err) => {
        console.error('Erreur lors du chargement des notifications:', err);
        this.loadingNotifications = false;
      }
    });
  }

  mapNotificationType(apiType: string): NotificationType {
    const mapping: Record<string, NotificationType> = {
      'Rappel': 'Rappel',
      'Alerte': 'Retard',
      'Info': 'Instruction',
      'Changement': 'Personnalisé',
    };
    return mapping[apiType] || 'Personnalisé';
  }

  openModal(garde: any) {
    this.modalGarde = garde;
    this.notifType = 'Rappel';
    this.notifMessage = this.getDefaultMessage('Rappel', garde);
    this.showModal = true;
  }

  closeModal() {
    this.showModal = false;
    this.modalGarde = null;
    this.notifMessage = '';
  }

  sendNotification() {
    if (!this.modalGarde || !this.notifMessage.trim()) return;

    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      console.error('Utilisateur non connecté');
      return;
    }

    this.loadingSendNotification = true;

    // Mapper le type de notification vers le type API
    const apiType = this.mapTypeToApi(this.notifType);
    const title = `${this.notifType} - ${this.modalGarde.prenom} ${this.modalGarde.nom}`;

    // Créer la notification via l'API HTTP directement pour inclure senderId
    this.http.post<{ data: any; message: string }>(
      `${this.apiUrl}/api/notifications`,
      {
        militaireId: this.modalGarde.militaireId,
        senderId: currentUser.id, // Le chef de poste est l'expéditeur
        type: apiType,
        title: title,
        message: this.notifMessage.trim(),
      }
    ).subscribe({
      next: (response) => {
        const notification = response.data;
        // Ajouter à l'historique local
        const recipientName = `${this.modalGarde.prenom} ${this.modalGarde.nom}`;
        this.notifications.unshift({
          id: notification.id.toString(),
          date: notification.createdAt || new Date().toISOString(),
          recipientId: this.modalGarde.militaireId.toString(),
          recipientName: recipientName,
          type: this.notifType,
          message: this.notifMessage.trim(),
          status: 'Envoyée' as const,
        });
        this.loadingSendNotification = false;
        this.closeModal();
        // Recharger les notifications pour avoir les données à jour
        this.loadNotifications();
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.loadingSendNotification = false;
        this.showToast('Erreur lors de l\'envoi de la notification', 'error');
      }
    });
  }

  mapTypeToApi(type: NotificationType): 'Rappel' | 'Changement' | 'Alerte' | 'Info' {
    const mapping: Record<NotificationType, 'Rappel' | 'Changement' | 'Alerte' | 'Info'> = {
      'Rappel': 'Rappel',
      'Retard': 'Alerte',
      'Absence': 'Alerte',
      'Instruction': 'Info',
      'Fin de garde': 'Rappel',
      'Personnalisé': 'Info',
    };
    return mapping[type] || 'Info';
  }

  getDefaultMessage(type: NotificationType, garde: any) {
    switch (type) {
      case 'Rappel':
        return `Votre garde commence dans 10 minutes.`;
      case 'Retard':
        return `Expliquez la raison de votre retard.`;
      case 'Absence':
        return `Vous avez été déclaré absent. Merci de contacter l'administrateur.`;
      case 'Instruction':
        return `Allez au point de surveillance 2.`;
      case 'Fin de garde':
        return `Votre garde se termine dans 30 minutes.`;
      default:
        return '';
    }
  }

  applyFilters() {
    return this.notifications.filter(n => {
      if (this.filterMilitaire && !n.recipientName.toLowerCase().includes(this.filterMilitaire.toLowerCase())) return false;
      if (this.filterType && n.type !== this.filterType) return false;
      if (this.filterFrom && new Date(n.date) < new Date(this.filterFrom)) return false;
      if (this.filterTo && new Date(n.date) > new Date(this.filterTo)) return false;
      return true;
    });
  }

  trackByGarde(_: number, g: any) {
    return g.id;
  }

  // Ouvrir le modal de confirmation
  openConfirmModal(notif: any): void {
    this.selectedNotification = notif;
    this.confirmComment = '';
    this.showConfirmModal = true;
  }

  // Fermer le modal de confirmation
  closeConfirmModal(): void {
    this.showConfirmModal = false;
    this.selectedNotification = null;
    this.confirmComment = '';
  }

  // Confirmer la notification
  confirmNotification(): void {
    if (!this.selectedNotification || !this.selectedNotification.notificationId) {
      this.showToast('Notification invalide.', 'error');
      return;
    }

    this.loadingDecision = true;
    this.notificationService.confirmerNotification(
      this.selectedNotification.notificationId,
      this.confirmComment.trim() || undefined
    ).subscribe({
      next: () => {
        this.loadingDecision = false;
        this.showToast('Notification confirmée avec succès. Le militaire a été notifié par email.', 'success');
        this.closeConfirmModal();
        // Recharger les notifications
        this.loadNotifications();
      },
      error: (err: any) => {
        this.loadingDecision = false;
        console.error('Erreur lors de la confirmation:', err);
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors de la confirmation.';
        this.showToast(errorMessage, 'error');
      }
    });
  }

  // Ouvrir le modal de rejet
  openRejectModal(notif: any): void {
    this.selectedNotification = notif;
    this.rejectComment = '';
    this.showRejectModal = true;
  }

  // Fermer le modal de rejet
  closeRejectModal(): void {
    this.showRejectModal = false;
    this.selectedNotification = null;
    this.rejectComment = '';
  }

  // Rejeter la notification
  rejectNotification(): void {
    if (!this.selectedNotification || !this.selectedNotification.notificationId) {
      this.showToast('Notification invalide.', 'error');
      return;
    }

    if (!this.rejectComment.trim() || this.rejectComment.trim().length < 10) {
      this.showToast('Un commentaire d\'au moins 10 caractères est requis pour rejeter.', 'warning');
      return;
    }

    this.loadingDecision = true;
    this.notificationService.rejeterNotification(
      this.selectedNotification.notificationId,
      this.rejectComment.trim()
    ).subscribe({
      next: () => {
        this.loadingDecision = false;
        this.showToast('Notification rejetée. Le militaire a été notifié par email.', 'success');
        this.closeRejectModal();
        // Recharger les notifications
        this.loadNotifications();
      },
      error: (err: any) => {
        this.loadingDecision = false;
        console.error('Erreur lors du rejet:', err);
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors du rejet.';
        this.showToast(errorMessage, 'error');
      }
    });
  }

  private showToast(message: string, type: 'error' | 'success' | 'warning') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 5000);
  }
}

