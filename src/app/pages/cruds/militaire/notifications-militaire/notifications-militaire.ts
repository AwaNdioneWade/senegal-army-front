import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotificationService, Notification as NotificationModel } from '../../../../services/notification.service';
import { AuthService, AuthUser } from '../../../../services/auth.service';

type NotificationType = 'Rappel' | 'Planning' | 'Statut' | 'Incident' | 'Information';
type NotificationSource = 'Admin' | 'Chef de poste' | 'Système';
type RequestType = 'presence' | 'retard' | 'demande' | 'autre';

interface NotificationRecord {
  id: string;
  titre: string;
  message: string;
  type: NotificationType;
  date: string;
  source: NotificationSource;
  garde?: string;
  statut: 'Non lue' | 'Lue';
  importance: 'haute' | 'normale';
  remarqueChef?: string;
}

interface FilterState {
  type: NotificationType | '';
  source: NotificationSource | '';
  statut: 'Non lue' | 'Lue' | '';
  search: string;
}

interface OutgoingRequest {
  id: string;
  type: RequestType;
  message: string;
  destination: string;
  createdAt: string;
  status: 'Envoyé' | 'En attente';
}

interface RequestForm {
  type: RequestType;
  destination: string;
  message: string;
}

@Component({
  selector: 'app-notifications-militaire',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './notifications-militaire.html',
  styleUrl: './notifications-militaire.css',
})
export class NotificationsMilitaire implements OnInit {
  private notificationService = inject(NotificationService);
  private authService = inject(AuthService);
  
  notifications: NotificationRecord[] = [];
  loading = false;
  sendingRequest = false; // Indicateur de chargement pour l'envoi de message

  filters: FilterState = {
    type: '',
    source: '',
    statut: '',
    search: '',
  };

  selectedNotification: NotificationRecord | null = null;
  showDetailPanel = false;
  requestHistory: OutgoingRequest[] = [
    {
      id: 'req-001',
      type: 'presence',
      message: 'Présence confirmée hier à 17h55.',
      destination: 'Chef de poste Diop',
      createdAt: this.shiftDays(-1),
      status: 'Envoyé',
    },
    {
      id: 'req-002',
      type: 'retard',
      message: 'Prévenu de 5 min de retard le 15 nov.',
      destination: 'Chef de poste Dia',
      createdAt: this.shiftDays(-5),
      status: 'En attente',
    },
  ];
  requestForm: RequestForm = {
    type: 'presence',
    destination: 'Chef de poste Diop',
    message: '',
  };
  requestFeedback: { type: 'success' | 'warning'; text: string } | null = null;

  typeOptions: (NotificationType | '')[] = ['', 'Rappel', 'Planning', 'Statut', 'Incident', 'Information'];
  sourceOptions: (NotificationSource | '')[] = ['', 'Admin', 'Chef de poste', 'Système'];
  statutOptions: ('Non lue' | 'Lue' | '')[] = ['', 'Non lue', 'Lue'];
  requestDestinations: string[] = ['Chef de poste Diop', 'Chef de poste Dia', 'Admin central'];

  get unreadNotifications(): NotificationRecord[] {
    return this.filteredNotifications.filter((notif) => notif.statut === 'Non lue');
  }

  get readNotifications(): NotificationRecord[] {
    return this.filteredNotifications.filter((notif) => notif.statut === 'Lue');
  }

  get filteredNotifications(): NotificationRecord[] {
    return this.notifications
      .filter((notif) => {
        if (this.filters.type && notif.type !== this.filters.type) return false;
        if (this.filters.source && notif.source !== this.filters.source) return false;
        if (this.filters.statut && notif.statut !== this.filters.statut) return false;
        if (this.filters.search) {
          const haystack = `${notif.titre} ${notif.message} ${notif.garde || ''}`.toLowerCase();
          if (!haystack.includes(this.filters.search.toLowerCase().trim())) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  openDetail(notif: NotificationRecord) {
    this.selectedNotification = notif;
    this.showDetailPanel = true;
    if (notif.statut === 'Non lue') {
      this.markAsRead(notif);
    }
  }

  closeDetail() {
    this.showDetailPanel = false;
    this.selectedNotification = null;
  }

  markAsRead(notif: NotificationRecord) {
    if (notif.statut === 'Lue') return;
    
    // Convertir l'ID string en number pour l'API
    const notificationId = parseInt(notif.id);
    if (isNaN(notificationId)) {
      // Si l'ID n'est pas un nombre, c'est une ancienne notification mockée
      notif.statut = 'Lue';
      return;
    }
    
    this.notificationService.markAsSeen(notificationId).subscribe({
      next: () => {
    notif.statut = 'Lue';
      },
      error: (err) => {
        console.error('Erreur lors de la mise à jour de la notification:', err);
      }
    });
  }

  sendRequest(type?: RequestType, overrideMessage?: string) {
    const currentUser: AuthUser | null = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.requestFeedback = { type: 'warning', text: 'Vous devez être connecté pour envoyer un message.' };
      setTimeout(() => (this.requestFeedback = null), 3500);
      return;
    }

    const selectedType = type ?? this.requestForm.type;
    const template = this.requestTemplates[selectedType];
    const note = (overrideMessage ?? this.requestForm.message).trim();
    const destination = this.requestForm.destination;
    const message = note || template.message;

    // Vérifier que le message n'est pas vide
    if (!message || message.trim() === '') {
      this.requestFeedback = { type: 'warning', text: 'Veuillez saisir un message ou sélectionner un type de message.' };
      setTimeout(() => (this.requestFeedback = null), 3500);
      return;
    }

    // Activer l'indicateur de chargement
    this.sendingRequest = true;
    this.requestFeedback = null;

    // Envoyer les notifications au chef de poste et à l'admin via l'API
    this.notificationService.notifyChefAndAdmin({
      militaireId: currentUser.id,
      type: selectedType,
      message: message,
      destination: destination,
    }).subscribe({
      next: (response) => {
        this.sendingRequest = false;

    const entry: OutgoingRequest = {
      id: this.generateId(),
      type: selectedType,
      message,
      destination,
      createdAt: new Date().toISOString(),
      status: 'Envoyé',
    };

    this.requestHistory = [entry, ...this.requestHistory].slice(0, 6);
    this.requestForm.message = '';
        
        const notificationsCount = response.notifications?.length || 0;
        const feedbackMessage = notificationsCount > 0 
          ? `✅ Message transmis avec succès. ${notificationsCount} notification(s) envoyée(s) au chef de poste et à l'admin.`
          : '✅ Message transmis avec succès.';
        
        this.requestFeedback = { type: 'success', text: feedbackMessage };
        setTimeout(() => (this.requestFeedback = null), 5000);
      },
      error: (err) => {
        this.sendingRequest = false;
        console.error('Erreur lors de l\'envoi des notifications:', err);
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors de l\'envoi du message. Veuillez réessayer.';
        this.requestFeedback = { type: 'warning', text: `❌ ${errorMessage}` };
        setTimeout(() => (this.requestFeedback = null), 5000);
      }
    });
  }

  toggleRead(notif: NotificationRecord) {
    const newStatus = notif.statut === 'Lue' ? 'Non lue' : 'Lue';
    
    // Convertir l'ID string en number pour l'API
    const notificationId = parseInt(notif.id);
    if (isNaN(notificationId)) {
      // Si l'ID n'est pas un nombre, c'est une ancienne notification mockée
      notif.statut = newStatus;
      return;
    }
    
    if (newStatus === 'Lue') {
      // Marquer comme lue
      this.notificationService.markAsSeen(notificationId).subscribe({
        next: () => {
          notif.statut = 'Lue';
        },
        error: (err) => {
          console.error('Erreur lors de la mise à jour de la notification:', err);
        }
      });
    } else {
      // Note: L'API ne permet pas de "dé-marquer" une notification comme non lue
      // On peut juste mettre à jour localement pour l'affichage
      notif.statut = 'Non lue';
    }
  }

  resetFilters() {
    this.filters = { type: '', source: '', statut: '', search: '' };
  }

  badgeClass(notif: NotificationRecord): string {
    if (notif.importance === 'haute') {
      return 'bg-[#D9534F]/20 text-[#D9534F] border border-[#D9534F]/40';
    }
    if (notif.statut === 'Non lue') {
      return 'bg-[#F0AD4E]/20 text-[#F0AD4E] border border-[#F0AD4E]/40';
    }
    return 'bg-white/5 text-greyLight border border-white/10';
  }

  sourceTagClass(source: NotificationSource): string {
    switch (source) {
      case 'Admin':
        return 'bg-[#3BB143]/15 text-[#3BB143]';
      case 'Chef de poste':
        return 'bg-[#F0AD4E]/15 text-[#F0AD4E]';
      default:
        return 'bg-[#4B80FF]/15 text-[#4B80FF]';
    }
  }

  typeIcon(type: NotificationType): string {
    switch (type) {
      case 'Rappel':
        return 'bell';
      case 'Planning':
        return 'calendar';
      case 'Statut':
        return 'shield';
      case 'Incident':
        return 'alert';
      case 'Information':
        return 'info';
      default:
        return 'info';
    }
  }

  trackByNotif(_: number, notif: NotificationRecord): string {
    return notif.id;
  }

  trackByRequest(_: number, req: OutgoingRequest): string {
    return req.id;
  }

  private shiftMinutes(delta: number): string {
    const date = new Date();
    date.setMinutes(date.getMinutes() + delta);
    return date.toISOString();
  }

  private shiftHours(delta: number): string {
    const date = new Date();
    date.setHours(date.getHours() + delta);
    return date.toISOString();
  }

  private shiftDays(delta: number): string {
    const date = new Date();
    date.setDate(date.getDate() + delta);
    return date.toISOString();
  }

  readonly requestTemplates: Record<RequestType, { label: string; message: string }> = {
    presence: {
      label: 'Présence confirmée',
      message: 'Je confirme être arrivé à mon poste et être opérationnel.',
    },
    retard: {
      label: 'Retard annoncé',
      message: 'Je risque un retard exceptionnel (ETA 10 min).',
    },
    demande: {
      label: 'Demande spécifique',
      message: 'Demande de consigne ou d’équipement envoyée.',
    },
    autre: {
      label: 'Message personnalisé',
      message: 'Message transmis depuis le module notifications.',
    },
  };

  private generateId(): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return `req-${Math.random().toString(36).substring(2, 9)}`;
  }

  ngOnInit(): void {
    this.loadNotifications();
  }

  private loadNotifications(): void {
    const currentUser: AuthUser | null = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      console.error('Utilisateur non connecté');
      return;
    }

    this.loading = true;
    this.notificationService.getNotifications(currentUser.id).subscribe({
      next: (notifications: NotificationModel[]) => {
        // Convertir les notifications de l'API au format attendu par le template
        this.notifications = notifications.map((notif) => {
          // Déterminer la source basée sur le type
          let source: NotificationSource = 'Système';
          if (notif.type === 'Alerte' || notif.type === 'Changement') {
            source = 'Chef de poste';
          } else if (notif.type === 'Info') {
            source = 'Admin';
          }
          
          // Formater la date
          const createdAt = new Date(notif.createdAt);
          
          // Extraire les informations de la garde si disponible
          let gardeInfo = '';
          if (notif.garde && notif.garde.posteNom && notif.garde.dateGarde) {
            const dateGarde = new Date(notif.garde.dateGarde);
            gardeInfo = `${notif.garde.posteNom} · ${dateGarde.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}`;
          }
          
          // Déterminer l'importance basée sur le type
          const importance: 'haute' | 'normale' = 
            (notif.type === 'Alerte' || notif.type === 'Rappel') ? 'haute' : 'normale';
          
          // Mapper le type de l'API vers le type du template
          let mappedType: NotificationType = 'Information';
          switch (notif.type) {
            case 'Rappel':
              mappedType = 'Rappel';
              break;
            case 'Changement':
              mappedType = 'Planning'; // 'Changement' de l'API devient 'Planning' dans le template
              break;
            case 'Alerte':
              mappedType = 'Incident';
              break;
            case 'Info':
              mappedType = 'Information';
              break;
          }
          
          return {
            id: notif.id.toString(),
            titre: notif.title,
            message: notif.message,
            type: mappedType,
            date: createdAt.toISOString(),
            source: source,
            garde: gardeInfo || undefined,
            statut: notif.seen ? 'Lue' : 'Non lue',
            importance: importance,
          };
        });
        
        this.loading = false;
      },
      error: (error: any) => {
        console.error('Erreur lors du chargement des notifications:', error);
        this.loading = false;
        // En cas d'erreur, on garde un tableau vide plutôt que des données mockées
        this.notifications = [];
      }
    });
  }
}
