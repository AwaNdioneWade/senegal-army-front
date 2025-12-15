import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotificationService, Notification } from '../../../../services/notification.service';
import { AuthService, AuthUser } from '../../../../services/auth.service';
import { MilitaireService, Militaire } from '../../../../services/militaire.service';
import { ChefsPostesService, ChefPoste } from '../../../../services/chefs-postes.service';
import { forkJoin, of, Observable } from 'rxjs';
import { switchMap, catchError, map } from 'rxjs/operators';

type NotificationCategory = 'Garde' | 'Alerte' | 'Information' | 'Discipline';
type NotificationStatus = 'Envoyée' | 'Reçue' | 'Non lue' | 'Lue';
type FilterPeriod = 'today' | 'week' | 'month' | '';

interface NotificationRecord {
  id: string;
  titre: string;
  message: string;
  type: NotificationCategory;
  destinataire: string;
  destinataireRole: 'Militaire' | 'Chef de poste';
  date: string;
  statut: NotificationStatus;
  origine: 'Automatique' | 'Chef de poste' | 'Admin';
  critique?: boolean;
  programmee?: boolean;
  decision?: 'confirmed' | 'rejected' | null;
  decisionAt?: string | null;
  decisionComment?: string | null;
  notificationId?: number; // ID réel de la notification pour les appels API
}

interface StatCard {
  label: string;
  value: string;
  detail: string;
  progress: number;
  accent: string;
  chip?: string;
}

interface NotificationTypeCard {
  type: NotificationCategory;
  description: string;
  highlights: string[];
  icon: string;
  accent: string;
}

interface NotificationTemplate {
  title: string;
  message: string;
  type: NotificationCategory;
  tag: string;
}

interface AutoRule {
  title: string;
  description: string;
  trigger: string;
  frequency: string;
  critical?: boolean;
}

type TimelineEventStatus = NotificationStatus | 'Automatique' | 'Planifiée';

interface TimelineEvent {
  label: string;
  details: string;
  time: string;
  source: string;
  status: TimelineEventStatus;
  type: NotificationCategory;
}

interface NotificationDraft {
  selectedMilitaireId: number | null;
  type: NotificationCategory;
  message: string;
}

@Component({
  selector: 'app-notifications-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './notifications-admin.html',
  styleUrl: './notifications-admin.css',
})
export class NotificationsAdmin implements OnInit {
  private notificationService = inject(NotificationService);
  private authService = inject(AuthService);
  private militaireService = inject(MilitaireService);
  private chefsPostesService = inject(ChefsPostesService);
  
  notifications: NotificationRecord[] = [];
  loading = false;
  sendingNotification = false;
  militairesList: Militaire[] = [];
  loadingMilitaires = false;
  
  get criticalNotifications(): NotificationRecord[] {
    return this.notifications
      .filter((n) => n.critique && n.statut !== 'Lue')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5); // Limiter à 5 pour l'affichage
  }

  notificationTypeCards: NotificationTypeCard[] = [
    {
      type: 'Garde',
      description: 'Rappels automatiques, affectations et changements d’horaires liés aux gardes.',
      highlights: ['Rappel de début', 'Changement d’horaire', 'Nouvelle affectation'],
      icon: 'calendar',
      accent: 'text-[#3BB143]',
    },
    {
      type: 'Alerte',
      description: 'Absences, retards ou incidents signalés par les chefs de poste.',
      highlights: ['Retard signalé', 'Absence non justifiée', 'Incident de garde'],
      icon: 'alert',
      accent: 'text-[#F0AD4E]',
    },
    {
      type: 'Discipline',
      description: 'Directives officielles, suspensions ou avertissements disciplinaires.',
      highlights: ['Avertissement', 'Suspension', 'Réactivation'],
      icon: 'shield',
      accent: 'text-[#D9534F]',
    },
  ];

  quickTemplates: NotificationTemplate[] = [
    {
      title: 'Rappel de prise de poste',
      message: 'Vous êtes affecté au Poste Delta aujourd’hui à 18h.',
      type: 'Garde',
      tag: 'Automatique',
    },
    {
      title: 'Rappel imminent',
      message: 'Votre garde commence dans 15 minutes.',
      type: 'Garde',
      tag: 'Rappel',
    },
    {
      title: 'Signalement de retard',
      message: 'Signalement : retard de 10 minutes. Merci de répondre immédiatement.',
      type: 'Alerte',
      tag: 'Discipline',
    },
    {
      title: 'Changement horaire',
      message: 'Changement : votre garde est déplacée à 22h.',
      type: 'Information',
      tag: 'Planning',
    },
    {
      title: 'Absence non justifiée',
      message: 'Alerte : absence non justifiée. Contactez votre supérieur.',
      type: 'Discipline',
      tag: 'Critique',
    },
  ];

  autoRules: AutoRule[] = [
    {
      title: 'Affectation à une garde',
      description: 'Notification instantanée lors de l’enregistrement d’une nouvelle garde.',
      trigger: 'Création planning',
      frequency: 'Toujours',
    },
    {
      title: 'Rappel avant prise de poste',
      description: 'Rappel automatique 30 min et 1 h avant le début d’une garde.',
      trigger: 'Horaires de garde',
      frequency: '30 min & 1 h',
    },
    {
      title: 'Signalement chef de poste',
      description: 'Transmission immédiate à l’admin en cas de retard ou absence.',
      trigger: 'Chef de poste',
      frequency: 'Temps réel',
      critical: true,
    },
    {
      title: 'Clôture de garde',
      description: 'Confirmation envoyée au militaire et au chef de poste en fin de garde.',
      trigger: 'Fin de garde',
      frequency: 'Automatique',
    },
  ];

  timeline: TimelineEvent[] = [];

  searchTerm = '';
  filterType: NotificationCategory | '' = '';
  filterStatus: NotificationStatus | '' = '';
  filterAudience: 'Militaire' | 'Chef de poste' | '' = '';
  filterOrigin: NotificationRecord['origine'] | '' = '';
  filterPeriod: FilterPeriod = 'week';

  filterPeriods: { value: FilterPeriod; label: string }[] = [
    { value: '', label: 'Tout' },
    { value: 'today', label: 'Aujourd’hui' },
    { value: 'week', label: '7 derniers jours' },
    { value: 'month', label: '30 derniers jours' },
  ];

  origins: NotificationRecord['origine'][] = ['Automatique', 'Chef de poste', 'Admin'];

  statusLegend: { label: NotificationStatus; description: string }[] = [
    { label: 'Envoyée', description: 'Message transmis (en attente de lecture)' },
    { label: 'Reçue', description: 'Confirmée par le destinataire' },
    { label: 'Non lue', description: 'Reçue mais pas encore ouverte' },
    { label: 'Lue', description: 'Ouverture confirmée' },
  ];

  feedbackMessage: { type: 'success' | 'warning'; text: string } | null = null;
  
  // Modals pour confirmer/rejeter
  showConfirmModal = false;
  showRejectModal = false;
  selectedNotification: NotificationRecord | null = null;
  confirmComment = '';
  rejectComment = '';
  loadingDecision = false;

  draft: NotificationDraft = this.createDraft();

  get statCards(): StatCard[] {
    const total = this.notifications.length;
    const unread = this.notifications.filter(n => n.statut === 'Non lue').length;
    const critical = this.notifications.filter(n => n.critique && n.statut !== 'Lue').length;
    const scheduled = this.notifications.filter(n => n.programmee).length;
    const automatic = this.notifications.filter(n => n.origine === 'Automatique').length;

    return [
      {
        label: 'Notifications envoyées',
        value: total.toString().padStart(2, '0'),
        detail: '+12% vs semaine dernière',
        progress: Math.min(100, total * 8),
        accent: 'text-white',
        chip: 'Semaine en cours',
      },
      {
        label: 'Non lues',
        value: unread.toString(),
        detail: 'Suivi temps réel',
        progress: total ? (unread / total) * 100 : 0,
        accent: 'text-[#F0AD4E]',
      },
      {
        label: 'Critiques à suivre',
        value: critical.toString(),
        detail: 'Alertes & discipline',
        progress: Math.min(100, critical * 25),
        accent: 'text-[#D9534F]',
      },
      {
        label: 'Automatiques / planifiées',
        value: `${automatic}/${scheduled}`,
        detail: 'Automatique vs planifié',
        progress: scheduled ? 65 : 35,
        accent: 'text-[#3BB143]',
      },
    ];
  }

  get filteredNotifications(): NotificationRecord[] {
    const search = this.searchTerm.toLowerCase().trim();
    const threshold = this.getThresholdDate(this.filterPeriod);

    return this.notifications
      .filter((notif) => {
        if (this.filterType && notif.type !== this.filterType) return false;
        if (this.filterStatus && notif.statut !== this.filterStatus) return false;
        if (this.filterAudience && notif.destinataireRole !== this.filterAudience) return false;
        if (this.filterOrigin && notif.origine !== this.filterOrigin) return false;
        if (threshold && new Date(notif.date).getTime() < threshold.getTime()) return false;

        if (search) {
          const haystack = `${notif.titre} ${notif.message} ${notif.destinataire} ${notif.destinataireRole}`.toLowerCase();
          if (!haystack.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  get unreadCriticalCount(): number {
    return this.notifications.filter((n) => n.critique && n.statut !== 'Lue').length;
  }

  get nextProgrammedCount(): number {
    return this.notifications.filter((n) => n.programmee).length;
  }

  statusClass(status: NotificationStatus): string {
    switch (status) {
      case 'Envoyée':
        return 'bg-white/5 text-white border border-white/10';
      case 'Reçue':
        return 'bg-[#3BB143]/15 text-[#3BB143] border border-[#3BB143]/40';
      case 'Non lue':
        return 'bg-[#F0AD4E]/15 text-[#F0AD4E] border border-[#F0AD4E]/40';
      case 'Lue':
        return 'bg-[#1E3A5F] text-greyExtraLight border border-white/5';
      default:
        return 'bg-white/10 text-white';
    }
  }

  originClass(origin: NotificationRecord['origine']): string {
    switch (origin) {
      case 'Automatique':
        return 'bg-primary/10 text-primary';
      case 'Chef de poste':
        return 'bg-[#F0AD4E]/15 text-[#F0AD4E]';
      default:
        return 'bg-[#3BB143]/15 text-[#3BB143]';
    }
  }

  toggleTypeFilter(type: NotificationCategory) {
    this.filterType = this.filterType === type ? '' : type;
  }

  clearFilters() {
    this.searchTerm = '';
    this.filterType = '';
    this.filterStatus = '';
    this.filterAudience = '';
    this.filterOrigin = '';
    this.filterPeriod = '';
  }

  applyTemplate(template: NotificationTemplate) {
    this.draft.type = template.type;
    this.draft.message = template.message;
  }

  setFeedback(type: 'success' | 'warning', text: string) {
    this.feedbackMessage = { type, text };
    setTimeout(() => {
      this.feedbackMessage = null;
    }, 3500);
  }

  sendDraft() {
    if (!this.draft.message.trim()) {
      this.setFeedback('warning', 'Le message est requis avant l\'envoi.');
      return;
    }

    if (!this.draft.selectedMilitaireId) {
      this.setFeedback('warning', 'Veuillez sélectionner un militaire.');
      return;
    }

    this.sendingNotification = true;

    // Mapper le type du formulaire vers le type de l'API
    let apiType: 'Rappel' | 'Changement' | 'Alerte' | 'Info' = 'Info';
    if (this.draft.type === 'Garde') {
      apiType = 'Rappel';
    } else if (this.draft.type === 'Alerte') {
      apiType = 'Alerte';
    } else if (this.draft.type === 'Information') {
      apiType = 'Info';
    }

    const title = `${this.draft.type} – Message de l'administrateur`;

    // Envoyer la notification au militaire sélectionné
    this.notificationService.createNotification({
      militaireId: this.draft.selectedMilitaireId,
      type: apiType,
      title: title,
      message: this.draft.message.trim(),
    }).subscribe({
      next: (notification: Notification) => {
        this.sendingNotification = false;
        this.setFeedback('success', 'Notification envoyée avec succès.');
        this.draft = this.createDraft();
        // Recharger les notifications pour voir les nouvelles
        this.loadNotifications();
      },
      error: (err: any) => {
        this.sendingNotification = false;
        console.error('Erreur lors de l\'envoi de la notification:', err);
        this.setFeedback('warning', 'Erreur lors de l\'envoi de la notification.');
      }
    });
  }

  applyPeriod(period: FilterPeriod) {
    this.filterPeriod = period;
  }

  trackByNotification(_: number, notif: NotificationRecord): string {
    return notif.id;
  }

  trackByTimeline(_: number, item: TimelineEvent): string {
    return `${item.time}-${item.label}`;
  }

  private createDraft(): NotificationDraft {
    return {
      selectedMilitaireId: null,
      type: 'Garde',
      message: '',
    };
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

  private getThresholdDate(period: FilterPeriod): Date | null {
    const now = new Date();
    switch (period) {
      case 'today':
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
      case 'week':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      case 'month':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      default:
        return null;
    }
  }

  private generateId(): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return `notif-${Math.random().toString(36).substring(2, 9)}`;
  }

  ngOnInit(): void {
    this.loadNotifications();
    this.loadMilitaires();
  }
  
  loadMilitaires(): void {
    this.loadingMilitaires = true;
    this.militaireService.listAll(1, 1000).subscribe({
      next: (militaires: Militaire[]) => {
        this.militairesList = militaires || [];
        this.loadingMilitaires = false;
      },
      error: (error: any) => {
        console.error('Erreur lors du chargement des militaires:', error);
        this.loadingMilitaires = false;
        this.militairesList = [];
      }
    });
  }

  loadNotifications(): void {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id || currentUser.role !== 'admin') {
      console.error('Utilisateur non autorisé ou non connecté');
      this.loading = false;
      return;
    }

    this.loading = true;
    this.notificationService.getAdminNotifications(currentUser.id, 'admin').subscribe({
      next: (apiNotifications: Notification[]) => {
        this.notifications = apiNotifications.map((notif) => {
          // Mapper le type de l'API vers le type du composant
          let mappedType: NotificationCategory = 'Information';
          if (notif.type === 'Rappel' || notif.type === 'Changement') {
            mappedType = 'Garde';
          } else if (notif.type === 'Alerte') {
            mappedType = 'Alerte';
          } else if (notif.type === 'Info') {
            mappedType = 'Information';
          }
          // Note: 'Discipline' n'est pas mappé depuis l'API (les types API sont: 'Rappel', 'Changement', 'Alerte', 'Info')

          // Déterminer le statut
          let statut: NotificationStatus = notif.seen ? 'Lue' : 'Non lue';
          if (notif.readAt) {
            statut = 'Lue';
          } else if (!notif.seen) {
            statut = 'Non lue';
          }

          // Déterminer l'origine
          let origine: 'Automatique' | 'Chef de poste' | 'Admin' = 'Automatique';
          if (notif.senderName) {
            // Si c'est un militaire qui a envoyé, c'est via "Informer mon chef"
            origine = 'Chef de poste';
          } else if (notif.militaireId) {
            // Notification automatique pour un militaire
            origine = 'Automatique';
          } else {
            origine = 'Admin';
          }

          // Déterminer le destinataire
          let destinataire = 'Admin';
          let destinataireRole: 'Militaire' | 'Chef de poste' = 'Militaire';
          
          if (notif.senderName) {
            destinataire = notif.senderName;
            destinataireRole = 'Militaire'; // Le sender est un militaire
          } else if (notif.militaireId) {
            destinataire = `Militaire #${notif.militaireId}`;
            destinataireRole = 'Militaire';
          }

          return {
            id: notif.id.toString(),
            titre: notif.title,
            message: notif.message,
            type: mappedType,
            destinataire: destinataire,
            destinataireRole: destinataireRole,
            date: notif.createdAt,
            statut: statut,
            origine: origine,
            critique: mappedType === 'Alerte',
            programmee: false,
            decision: notif.decision || null,
            decisionAt: notif.decisionAt || null,
            decisionComment: notif.decisionComment || null,
            notificationId: notif.id, // ID réel pour les appels API
          };
        });
        
        // Mettre à jour la chronologie avec les notifications réelles
        this.updateTimeline();
        
        this.loading = false;
      },
      error: (error: any) => {
        console.error('Erreur lors du chargement des notifications:', error);
        this.loading = false;
        this.notifications = [];
        this.timeline = []; // Réinitialiser la timeline en cas d'erreur
        this.setFeedback('warning', 'Erreur lors du chargement des notifications.');
      }
    });
  }
  
  updateTimeline(): void {
    // Prendre les 10 notifications les plus récentes pour la chronologie
    const recentNotifications = [...this.notifications]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10);
    
    this.timeline = recentNotifications.map((notif) => {
      // Formater la date pour l'affichage (heure seulement)
      const date = new Date(notif.date);
      const time = date.toLocaleTimeString('fr-FR', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: false 
      });
      
      // Déterminer le label selon le type et l'origine
      let label = notif.titre;
      if (notif.origine === 'Automatique') {
        if (notif.type === 'Garde') {
          label = 'Rappel automatique';
        } else if (notif.type === 'Alerte') {
          label = 'Alerte système';
        } else {
          label = 'Notification automatique';
        }
      } else if (notif.origine === 'Chef de poste') {
        label = 'Signalement chef de poste';
      } else if (notif.origine === 'Admin') {
        label = 'Directive admin';
      }
      
      // Déterminer la source
      let source = 'Système';
      if (notif.origine === 'Admin') {
        source = 'Admin central';
      } else if (notif.origine === 'Chef de poste') {
        source = notif.destinataire || 'Chef de poste';
      } else {
        source = 'Système';
      }
      
      // Déterminer le statut pour la timeline
      let timelineStatus: TimelineEventStatus = notif.statut;
      if (notif.programmee) {
        timelineStatus = 'Planifiée';
      } else if (notif.origine === 'Automatique') {
        timelineStatus = 'Automatique';
      }
      
      return {
        label: label,
        details: notif.message.length > 80 ? notif.message.substring(0, 80) + '...' : notif.message,
        time: time,
        source: source,
        status: timelineStatus,
        type: notif.type,
      };
    });
  }
  
  markAsRead(notif: NotificationRecord): void {
    const notificationId = parseInt(notif.id, 10);
    if (isNaN(notificationId)) {
      console.error('ID de notification invalide:', notif.id);
      return;
    }
    
    this.notificationService.markAsSeen(notificationId).subscribe({
      next: () => {
        // Mettre à jour le statut localement
        const index = this.notifications.findIndex(n => n.id === notif.id);
        if (index !== -1) {
          this.notifications[index].statut = 'Lue';
        }
        // Mettre à jour la timeline
        this.updateTimeline();
        this.setFeedback('success', 'Notification marquée comme lue.');
      },
      error: (err: any) => {
        console.error('Erreur lors du marquage de la notification comme lue:', err);
        this.setFeedback('warning', 'Erreur lors du marquage de la notification.');
      }
    });
  }
  
  prioritizeCritical(): void {
    if (this.criticalNotifications.length === 0) {
      this.setFeedback('warning', 'Aucune notification critique à prioriser.');
      return;
    }
    
    // Marquer toutes les notifications critiques comme lues
    const criticalIds = this.criticalNotifications.map(n => parseInt(n.id, 10)).filter(id => !isNaN(id));
    
    if (criticalIds.length === 0) {
      this.setFeedback('warning', 'Aucune notification critique valide à traiter.');
      return;
    }
    
    // Marquer chaque notification critique comme lue
    const markObservables = criticalIds.map(id => 
      this.notificationService.markAsSeen(id).pipe(
        catchError((err: any) => {
          console.error(`Erreur lors du marquage de la notification ${id}:`, err);
          return of(null);
        })
      )
    );
    
    forkJoin(markObservables).subscribe({
      next: (results: any[]) => {
        const successCount = results.filter(r => r !== null).length;
        
        // Mettre à jour le statut localement
        this.criticalNotifications.forEach(notif => {
          const index = this.notifications.findIndex(n => n.id === notif.id);
          if (index !== -1) {
            this.notifications[index].statut = 'Lue';
          }
        });
        
        // Mettre à jour la timeline
        this.updateTimeline();
        
        if (successCount > 0) {
          this.setFeedback('success', `${successCount} notification(s) critique(s) marquée(s) comme lue(s).`);
        } else {
          this.setFeedback('warning', 'Aucune notification n\'a pu être marquée comme lue.');
        }
      },
      error: (err: any) => {
        console.error('Erreur lors de la priorisation des notifications critiques:', err);
        this.setFeedback('warning', 'Erreur lors de la priorisation des notifications.');
      }
    });
  }

  // Ouvrir le modal de confirmation
  openConfirmModal(notif: NotificationRecord): void {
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
      this.setFeedback('warning', 'Notification invalide.');
      return;
    }

    this.loadingDecision = true;
    this.notificationService.confirmerNotification(
      this.selectedNotification.notificationId,
      this.confirmComment.trim() || undefined
    ).subscribe({
      next: () => {
        this.loadingDecision = false;
        this.setFeedback('success', 'Notification confirmée avec succès. Le militaire a été notifié par email.');
        this.closeConfirmModal();
        // Recharger les notifications
        this.loadNotifications();
      },
      error: (err: any) => {
        this.loadingDecision = false;
        console.error('Erreur lors de la confirmation:', err);
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors de la confirmation.';
        this.setFeedback('warning', errorMessage);
      }
    });
  }

  // Ouvrir le modal de rejet
  openRejectModal(notif: NotificationRecord): void {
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
      this.setFeedback('warning', 'Notification invalide.');
      return;
    }

    if (!this.rejectComment.trim() || this.rejectComment.trim().length < 10) {
      this.setFeedback('warning', 'Un commentaire d\'au moins 10 caractères est requis pour rejeter.');
      return;
    }

    this.loadingDecision = true;
    this.notificationService.rejeterNotification(
      this.selectedNotification.notificationId,
      this.rejectComment.trim()
    ).subscribe({
      next: () => {
        this.loadingDecision = false;
        this.setFeedback('success', 'Notification rejetée. Le militaire a été notifié par email.');
        this.closeRejectModal();
        // Recharger les notifications
        this.loadNotifications();
      },
      error: (err: any) => {
        this.loadingDecision = false;
        console.error('Erreur lors du rejet:', err);
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors du rejet.';
        this.setFeedback('warning', errorMessage);
      }
    });
  }
}
