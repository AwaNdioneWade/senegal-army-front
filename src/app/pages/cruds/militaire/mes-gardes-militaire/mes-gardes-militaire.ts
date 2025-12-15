import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GardeService, Garde, CommentaireGarde } from '../../../../services/garde.service';
import { AuthService, AuthUser } from '../../../../services/auth.service';
import { NotificationService, Notification as NotificationModel } from '../../../../services/notification.service';

type GuardStatus = 'Non commencé' | 'Prévue' | 'En route' | 'En poste' | 'Retard' | 'Absent' | 'Terminé';
type HistoryStatus = 'Présent' | 'Retard' | 'Absent';
type GuardSignalType = 'presence' | 'retard' | 'absent';

interface GuardRecord {
  id: string;
  poste: string;
  date: string;
  heureDebut: string;
  heureFin: string;
  chefPoste: string;
  statut: GuardStatus;
  remarque?: string;
  position?: string;
  notifications?: string[];
  heureSignalementDebut?: string; // Heure à laquelle le militaire a signalé sa présence
  signalements?: Array<{ type: GuardSignalType; heure: string }>; // Liste des signalements effectués
}

interface HistoryRecord extends GuardRecord {
  statutFinal: HistoryStatus;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  type: 'Rappel' | 'Changement' | 'Alerte' | 'Info';
  seen: boolean;
}

interface GuardSignal {
  id: string;
  type: GuardSignalType;
  label: string;
  message: string;
  timestamp: string;
  status: 'Envoyé' | 'Confirmé';
}

interface GuardSignalForm {
  type: GuardSignalType;
  note: string;
}

@Component({
  selector: 'app-mes-gardes-militaire',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './mes-gardes-militaire.html',
  styleUrl: './mes-gardes-militaire.css',
})
export class MesGardesMilitaire implements OnInit {
  private gardeService = inject(GardeService);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  todayGuard: GuardRecord = {
    id: '',
    poste: '',
    date: new Date().toISOString(),
    heureDebut: '',
    heureFin: '',
    chefPoste: '',
    statut: 'Non commencé',
    position: '',
    notifications: [],
  };

  upcomingGuards: GuardRecord[] = [];
  historyGuards: HistoryRecord[] = [];

  notifications: NotificationItem[] = [];

  selectedGuard: GuardRecord | HistoryRecord | null = null;
  showDetailModal = false;
  guardSignalHistory: GuardSignal[] = [
    {
      id: 'signal-001',
      type: 'presence',
      label: 'Présence confirmée',
      message: 'Signalement automatique · prise de poste validée hier à 17h55.',
      timestamp: this.shiftDays(-1),
      status: 'Confirmé',
    },
    {
      id: 'signal-002',
      type: 'retard',
      label: 'Retard accusé',
      message: 'Prévenu de 5 min de retard le 15 nov · accusé de réception du chef.',
      timestamp: this.shiftDays(-5),
      status: 'Confirmé',
    },
  ];
  guardSignalForm: GuardSignalForm = { type: 'presence', note: '' };
  
  // Toast
  toastMessage = signal<string | null>(null);
  toastType = signal<'error' | 'success' | 'warning'>('error');
  
  // Loaders
  loadingGardes = signal(true);
  loadingNotifications = signal(true);
  loadingFinGarde = signal(false);
  loadingImprevu = signal(false);
  loadingSignalementPresence = signal(false);
  loadingSignalementRetard = signal(false);
  loadingSignalementAbsent = signal(false);
  
  // Signalements effectués (pour gérer les boutons)
  signalementsEffectues: Set<GuardSignalType> = new Set();
  
  // Modal pour signaler fin de garde
  showFinGardeModal = false;
  finGardeCommentaire = '';
  finGardeHeure = '';
  // Champs du rapport de fin de garde
  rapportEtatGarde: 'normale' | 'incident_mineur' | 'incident_grave' = 'normale';
  rapportObservations = '';
  rapportSignalementIncident: 'oui' | 'non' = 'non';
  
  // Modal pour signaler imprévu
  showImprevuModal = false;
  imprevuType: 'quitter' | 'urgence' | 'probleme' | 'autre' = 'autre';
  imprevuCommentaire = '';

  get nextGuardLabel(): string {
    const next = this.upcomingGuards[0];
    return next ? `${next.poste} – ${this.formatDate(next.date)} ${next.heureDebut}` : 'Aucune garde planifiée';
  }

  get totalUpcoming(): number {
    return this.upcomingGuards.length;
  }

  get historySummary(): { present: number; retard: number; absent: number } {
    return this.historyGuards.reduce(
      (acc, guard) => {
        acc[this.toKey(guard.statutFinal)] += 1;
        return acc;
      },
      { present: 0, retard: 0, absent: 0 } as { present: number; retard: number; absent: number },
    );
  }

  openDetails(guard: GuardRecord | HistoryRecord) {
    this.selectedGuard = guard;
    this.showDetailModal = true;
  }

  closeDetails() {
    this.showDetailModal = false;
    this.selectedGuard = null;
  }

  markNotificationSeen(item: NotificationItem) {
    if (item.seen) return;
    
    // Convertir l'ID string en number pour l'API
    const notificationId = parseInt(item.id);
    if (isNaN(notificationId)) {
      // Si l'ID n'est pas un nombre, c'est une ancienne notification mockée
      item.seen = true;
      return;
    }
    
    this.notificationService.markAsSeen(notificationId).subscribe({
      next: () => {
    item.seen = true;
      },
      error: (err) => {
        console.error('Erreur lors de la mise à jour de la notification:', err);
      }
    });
  }

  sendGuardSignal(type?: GuardSignalType, customNote?: string) {
    const currentUser = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      this.showToast('Vous devez être connecté pour envoyer un signalement.', 'warning');
      return;
    }

    const selectedType = type ?? this.guardSignalForm.type;
    
    // Vérifier si le signalement est déjà fait (sauf pour retard qui permet présent/absent après)
    if (selectedType === 'presence' && this.signalementsEffectues.has('presence')) {
      this.showToast('Vous avez déjà signalé votre présence.', 'warning');
      return;
    }
    if (selectedType === 'absent' && this.signalementsEffectues.has('absent')) {
      this.showToast('Vous avez déjà signalé votre absence.', 'warning');
      return;
    }
    // Si absent est déjà signalé, on ne peut plus rien signaler
    if (this.signalementsEffectues.has('absent')) {
      this.showToast('Vous ne pouvez plus modifier votre signalement d\'absence.', 'warning');
      return;
    }
    // Si présent est déjà signalé, on ne peut plus signaler présent ou absent
    if (this.signalementsEffectues.has('presence') && (selectedType === 'presence' || selectedType === 'absent')) {
      this.showToast('Vous avez déjà signalé votre présence. Vous ne pouvez plus modifier ce signalement.', 'warning');
      return;
    }

    const template = this.guardSignalTemplates[selectedType];
    const note = (customNote ?? this.guardSignalForm.note).trim();
    const message = note || template.message;

    // Stocker l'heure de signalement
    const now = new Date();
    const heureSignalement = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    
    // Stocker l'heure de signalement du début (premier signalement)
    if (!this.todayGuard.heureSignalementDebut) {
      this.todayGuard.heureSignalementDebut = heureSignalement;
      if (this.todayGuard.id) {
        localStorage.setItem(`heureSignalement_${this.todayGuard.id}`, heureSignalement);
      }
    }

    // Initialiser la liste des signalements si nécessaire
    if (!this.todayGuard.signalements) {
      this.todayGuard.signalements = [];
    }

    // Ajouter ce signalement à la liste
    this.todayGuard.signalements.push({
      type: selectedType,
      heure: heureSignalement
    });

    // Stocker dans localStorage pour persister
    if (this.todayGuard.id) {
      localStorage.setItem(`signalements_${this.todayGuard.id}`, JSON.stringify(this.todayGuard.signalements));
    }

    // Mapper le type de signalement vers le type attendu par l'API
    let apiType: 'presence' | 'retard' | 'demande' | 'autre' = 'autre';
    if (selectedType === 'presence') {
      apiType = 'presence';
    } else if (selectedType === 'retard') {
      apiType = 'retard';
    } else if (selectedType === 'absent') {
      apiType = 'autre'; // L'absence est traitée comme "autre"
    }

    // Construire le message avec les détails de la garde
    const fullMessage = `${message}${this.todayGuard.poste ? ` - Garde au poste ${this.todayGuard.poste}` : ''}${this.todayGuard.date ? ` le ${new Date(this.todayGuard.date).toLocaleDateString('fr-FR')}` : ''}`;

    // Activer le loader spécifique au type de signalement
    if (selectedType === 'presence') {
      this.loadingSignalementPresence.set(true);
    } else if (selectedType === 'retard') {
      this.loadingSignalementRetard.set(true);
    } else if (selectedType === 'absent') {
      this.loadingSignalementAbsent.set(true);
    }

    // Envoyer la notification au chef de poste et à l'admin via l'API
    this.notificationService.notifyChefAndAdmin({
      militaireId: currentUser.id,
      type: apiType,
      message: fullMessage,
      destination: 'Chef de poste et Admin',
    }).subscribe({
      next: (response) => {
        // Marquer ce signalement comme effectué
        this.signalementsEffectues.add(selectedType);
        
        // Stocker dans localStorage
        if (this.todayGuard.id) {
          localStorage.setItem(`signalementsEffectues_${this.todayGuard.id}`, JSON.stringify(Array.from(this.signalementsEffectues)));
        }

        const payload: GuardSignal = {
          id: this.generateId(),
          type: selectedType,
          label: template.label,
          message: fullMessage,
          timestamp: new Date().toISOString(),
          status: 'Envoyé',
        };

        this.guardSignalHistory = [payload, ...this.guardSignalHistory].slice(0, 6);

        // Mettre à jour le statut local (visuel uniquement, le vrai statut est géré par le chef de poste)
        if (selectedType === 'presence') {
          this.todayGuard.statut = 'En poste';
        } else if (selectedType === 'retard') {
          this.todayGuard.statut = 'En route';
        } else if (selectedType === 'absent') {
          this.todayGuard.statut = 'Absent';
        }

        this.guardSignalForm.note = '';
        
        // Désactiver le loader spécifique
        if (selectedType === 'presence') {
          this.loadingSignalementPresence.set(false);
        } else if (selectedType === 'retard') {
          this.loadingSignalementRetard.set(false);
        } else if (selectedType === 'absent') {
          this.loadingSignalementAbsent.set(false);
        }
        
        const notificationsCount = response.notifications?.length || 0;
        const feedbackMessage = notificationsCount > 0 
          ? `Signalement transmis avec succès. ${notificationsCount} notification(s) envoyée(s) au chef de poste et à l'admin.`
          : 'Signalement transmis avec succès.';
        
        this.showToast(feedbackMessage, 'success');
      },
      error: (err) => {
        console.error('Erreur lors de l\'envoi du signalement:', err);
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors de l\'envoi du signalement.';
        this.showToast(errorMessage, 'error');
        
        // Désactiver le loader spécifique
        if (selectedType === 'presence') {
          this.loadingSignalementPresence.set(false);
        } else if (selectedType === 'retard') {
          this.loadingSignalementRetard.set(false);
        } else if (selectedType === 'absent') {
          this.loadingSignalementAbsent.set(false);
        }
        
        // Retirer le signalement de la liste en cas d'erreur
        this.todayGuard.signalements = this.todayGuard.signalements?.filter(s => s.type !== selectedType) || [];
      }
    });
  }
  
  // Vérifier si un rapport a été soumis pour la garde du jour
  rapportSoumis(): boolean {
    if (!this.todayGuard || !this.todayGuard.id) {
      return false;
    }
    
    const gardeId = this.todayGuard.id;
    
    // Vérifier si un rapport est stocké dans localStorage
    const rapportStored = localStorage.getItem(`rapport_${gardeId}`);
    if (rapportStored) {
      return true;
    }
    
    // Vérifier dans les gardes chargées depuis l'API si un rapport a été soumis
    // On peut vérifier si la garde a une heureSoumissionRapport ou heureFinEffective
    // Pour cela, on doit chercher dans la liste des gardes chargées
    // Mais comme on n'a pas accès direct à l'objet Garde original, on se base sur localStorage
    // qui est mis à jour lors de la soumission du rapport
    
    return false;
  }

  // Vérifier si un signalement peut être fait
  canSignal(type: GuardSignalType): boolean {
    // Si un rapport a déjà été soumis, aucun signalement n'est possible
    if (this.rapportSoumis()) {
      return false;
    }
    
    // Si absent est déjà signalé, aucun autre signalement possible
    if (this.signalementsEffectues.has('absent')) {
      return false;
    }
    // Si présent est déjà signalé, on ne peut plus signaler présent ou absent
    if (this.signalementsEffectues.has('presence') && (type === 'presence' || type === 'absent')) {
      return false;
    }
    // Si présent est déjà signalé, on ne peut plus signaler présent
    if (type === 'presence' && this.signalementsEffectues.has('presence')) {
      return false;
    }
    // Si absent est déjà signalé, on ne peut plus signaler absent
    if (type === 'absent' && this.signalementsEffectues.has('absent')) {
      return false;
    }
    // Retard permet toujours de signaler présent ou absent après
    return true;
  }

  statusClass(status: GuardStatus | HistoryStatus): string {
    switch (status) {
      case 'Présent':
      case 'En poste':
      case 'Terminé':
        return 'bg-[#3BB143]/15 text-[#3BB143] border border-[#3BB143]/40';
      case 'Prévue':
      case 'Non commencé':
        return 'bg-[#1E3A5F] text-white border border-white/20';
      case 'En route':
        return 'bg-[#F0AD4E]/15 text-[#F0AD4E] border border-[#F0AD4E]/40';
      case 'Retard':
        return 'bg-[#F0AD4E]/20 text-[#F0AD4E] border border-[#F0AD4E]/40';
      case 'Absent':
        return 'bg-[#D9534F]/20 text-[#D9534F] border border-[#D9534F]/40';
      default:
        return 'bg-white/10 text-white border border-white/20';
    }
  }

  notificationBadge(type: NotificationItem['type']): string {
    switch (type) {
      case 'Rappel':
        return 'text-[#3BB143] bg-[#3BB143]/10';
      case 'Changement':
        return 'text-[#4B80FF] bg-[#4B80FF]/15';
      case 'Alerte':
        return 'text-[#F0AD4E] bg-[#F0AD4E]/15';
      default:
        return 'text-greyLight bg-white/10';
    }
  }

  formatDate(date: string): string {
    return new Date(date).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' });
  }

  trackByGuard(_: number, guard: GuardRecord | HistoryRecord): string {
    return guard.id;
  }

  trackByNotification(_: number, notif: NotificationItem): string {
    return notif.id;
  }

  trackBySignal(_: number, signal: GuardSignal): string {
    return signal.id;
  }

  private shiftDays(delta: number): string {
    const date = new Date();
    date.setDate(date.getDate() + delta);
    return date.toISOString();
  }

  private toKey(status: HistoryStatus): 'present' | 'retard' | 'absent' {
    switch (status) {
      case 'Présent':
        return 'present';
      case 'Retard':
        return 'retard';
      default:
        return 'absent';
    }
  }

  private readonly guardSignalTemplates: Record<GuardSignalType, { label: string; message: string }> = {
    presence: {
      label: 'Présence confirmée',
      message: 'Je confirme être en poste et opérationnel.',
    },
    retard: {
      label: 'Retard annoncé',
      message: 'Je rencontre un retard exceptionnel (ETA 10 min).',
    },
    absent: {
      label: 'Absence signalée',
      message: 'Je ne pourrai pas être présent à cette garde.',
    },
  };

  private generateId(): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return `signal-${Math.random().toString(36).substring(2, 9)}`;
  }

  ngOnInit(): void {
    this.loadGardes();
    this.loadNotifications();
  }

  private loadGardes(): void {
    const currentUser: AuthUser | null = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      console.error('Utilisateur non connecté');
      this.loadingGardes.set(false);
      return;
    }

    this.loadingGardes.set(true);
    // Récupérer les gardes du militaire connecté depuis l'API
    this.gardeService.listByMilitaire(currentUser.id).subscribe({
      next: (mesGardes: Garde[]) => {
        
        // Séparer les gardes par catégorie
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        // Garde du jour (aujourd'hui)
        const todayGarde = mesGardes.find(g => {
          const gardeDate = new Date(g.dateGarde);
          gardeDate.setHours(0, 0, 0, 0);
          return gardeDate.getTime() === today.getTime();
        });

        if (todayGarde) {
          this.todayGuard = this.mapGardeToGuardRecord(todayGarde, true);
          
          // Charger les signalements depuis localStorage
          const gardeId = this.todayGuard.id;
          if (gardeId) {
            const signalementsStored = localStorage.getItem(`signalements_${gardeId}`);
            if (signalementsStored) {
              try {
                this.todayGuard.signalements = JSON.parse(signalementsStored);
              } catch (e) {
                console.error('Erreur lors du parsing des signalements:', e);
              }
            }
            
            const signalementsEffectuesStored = localStorage.getItem(`signalementsEffectues_${gardeId}`);
            if (signalementsEffectuesStored) {
              try {
                const array = JSON.parse(signalementsEffectuesStored);
                this.signalementsEffectues = new Set(array);
              } catch (e) {
                console.error('Erreur lors du parsing des signalements effectués:', e);
              }
            }
            
            // Si la garde a un rapport soumis depuis l'API, le stocker dans localStorage
            if (todayGarde.heureSoumissionRapport || todayGarde.heureFinEffective) {
              const rapportData = {
                etatGarde: todayGarde.etatGarde || 'normale',
                observations: todayGarde.observations || '',
                signalementIncident: todayGarde.signalementIncident || false,
                heureSoumission: todayGarde.heureSoumissionRapport || new Date().toISOString(),
                heureFinEffective: todayGarde.heureFinEffective || '',
              };
              localStorage.setItem(`rapport_${gardeId}`, JSON.stringify(rapportData));
            }
          }
        }

        // Gardes à venir (futures)
        this.upcomingGuards = mesGardes
          .filter(g => {
            const gardeDate = new Date(g.dateGarde);
            gardeDate.setHours(0, 0, 0, 0);
            const isTodayGarde = gardeDate.getTime() === today.getTime();
            // Exclure les gardes terminées (statut "Présent" pour les gardes passées signifie qu'elles sont validées)
            return !isTodayGarde && gardeDate.getTime() > today.getTime() && 
                   g.statut === 'Non commencé';
          })
          .sort((a, b) => new Date(a.dateGarde).getTime() - new Date(b.dateGarde).getTime())
          .map(g => this.mapGardeToGuardRecord(g));

        // Historique (passées ou terminées)
        this.historyGuards = mesGardes
          .filter(g => {
            const gardeDate = new Date(g.dateGarde);
            gardeDate.setHours(0, 0, 0, 0);
            // Exclure la garde du jour de l'historique
            const isTodayGarde = gardeDate.getTime() === today.getTime();
            // Inclure les gardes passées ou les gardes avec statut "Présent" (validées) qui ne sont pas aujourd'hui
            return (!isTodayGarde && gardeDate.getTime() < today.getTime()) || 
                   (g.statut === 'Présent' && !isTodayGarde && gardeDate.getTime() <= today.getTime());
          })
          .sort((a, b) => new Date(b.dateGarde).getTime() - new Date(a.dateGarde).getTime())
          .map(g => this.mapGardeToHistoryRecord(g));
        
        this.loadingGardes.set(false);
      },
      error: (error: any) => {
        console.error('Erreur lors du chargement des gardes:', error);
        this.loadingGardes.set(false);
      }
    });
  }

  private mapGardeToGuardRecord(garde: Garde, isToday: boolean = false): GuardRecord {
    const notifications: string[] = [];
    
    // Générer des notifications basées sur les commentaires
    if (garde.commentaires && garde.commentaires.length > 0) {
      garde.commentaires.forEach((comment: CommentaireGarde) => {
        notifications.push(`Commentaire de ${comment.user?.name || 'Chef de poste'}`);
      });
    }

    // Ajouter des notifications basées sur le statut
    if (garde.statut === 'Présent') {
      notifications.push('Présence confirmée par le chef de poste');
    } else if (garde.statut === 'En retard') {
      notifications.push('Retard signalé');
    }

    // Déterminer le statut pour l'affichage
    let displayStatut: GuardStatus = 'Prévue';
    if (garde.statut === 'Présent') {
      displayStatut = isToday ? 'En poste' : 'Terminé';
    } else if (garde.statut === 'En retard') {
      displayStatut = isToday ? 'Retard' : 'Terminé';
    } else if (garde.statut === 'Absent') {
      displayStatut = 'Absent';
    } else if (garde.statut === 'Non commencé') {
      displayStatut = 'Prévue';
    }

    // Extraire le premier commentaire comme remarque si disponible
    let remarque = garde.remarques;
    if (!remarque && garde.commentaires && garde.commentaires.length > 0) {
      remarque = garde.commentaires[0].commentaire;
    }

    // Récupérer l'heure de signalement depuis localStorage si disponible
    const gardeId = garde.id.toString();
    const heureSignalementStored = localStorage.getItem(`heureSignalement_${gardeId}`);
    const signalementsStored = localStorage.getItem(`signalements_${gardeId}`);
    let signalements: Array<{ type: GuardSignalType; heure: string }> | undefined = undefined;
    if (signalementsStored) {
      try {
        signalements = JSON.parse(signalementsStored);
      } catch (e) {
        console.error('Erreur lors du parsing des signalements:', e);
      }
    }
    
    return {
      id: gardeId,
      poste: garde.posteNom || 'Poste non défini',
      date: garde.dateGarde,
      heureDebut: this.formatHeure(garde.heureDebut),
      heureFin: this.formatHeure(garde.heureFin),
      chefPoste: garde.chefPosteNom || 'Non assigné',
      statut: displayStatut,
      position: garde.posteNom || '',
      notifications: notifications.length > 0 ? notifications : undefined,
      remarque: remarque,
      heureSignalementDebut: heureSignalementStored || undefined,
      signalements: signalements,
    };
  }

  private mapGardeToHistoryRecord(garde: Garde): HistoryRecord {
    const baseRecord = this.mapGardeToGuardRecord(garde, false);
    
    // Déterminer le statut final pour l'historique
    // Le statut a déjà été mappé par le service : "Fin de garde validée" -> "Présent", "Remplacé" -> "Absent"
    let statutFinal: HistoryStatus = 'Présent';
    
    if (garde.statut === 'Présent') {
      statutFinal = 'Présent';
    } else if (garde.statut === 'En retard') {
      statutFinal = 'Retard';
    } else if (garde.statut === 'Absent') {
      statutFinal = 'Absent';
    } else {
      // Pour les gardes "Non commencé" dans l'historique, on considère qu'elles n'ont pas eu lieu
      statutFinal = 'Absent';
    }

    // Extraire le premier commentaire comme remarque si disponible
    let remarque = garde.remarques;
    if (!remarque && garde.commentaires && garde.commentaires.length > 0) {
      remarque = garde.commentaires[0].commentaire;
    }

    return {
      ...baseRecord,
      statut: 'Terminé',
      statutFinal: statutFinal,
      remarque: remarque || 'Aucune remarque',
    };
  }

  private formatHeure(heure: string): string {
    if (!heure) return '';
    // Convertir "HH:mm" en "HHhmm"
    const parts = heure.split(':');
    if (parts.length >= 2) {
      return `${parts[0]}h${parts[1]}`;
    }
    return heure;
  }

  private loadNotifications(): void {
    const currentUser: AuthUser | null = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      console.error('Utilisateur non connecté');
      this.loadingNotifications.set(false);
      return;
    }

    this.loadingNotifications.set(true);
    this.notificationService.getNotifications(currentUser.id).subscribe({
      next: (notifications: NotificationModel[]) => {
        // Convertir les notifications de l'API au format attendu par le template
        this.notifications = notifications.map((notif) => {
          const createdAt = new Date(notif.createdAt);
          const now = new Date();
          const diffTime = now.getTime() - createdAt.getTime();
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
          
          let timeLabel = '';
          if (diffDays === 0) {
            timeLabel = `Aujourd'hui · ${createdAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
          } else if (diffDays === 1) {
            timeLabel = `Hier · ${createdAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
          } else {
            timeLabel = `${createdAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · ${createdAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
          }

          return {
            id: notif.id.toString(),
            title: notif.title,
            message: notif.message,
            time: timeLabel,
            type: notif.type,
            seen: notif.seen,
          };
        });
        this.loadingNotifications.set(false);
      },
      error: (error: any) => {
        console.error('Erreur lors du chargement des notifications:', error);
        // En cas d'erreur, on garde un tableau vide plutôt que des données mockées
        this.notifications = [];
        this.loadingNotifications.set(false);
      }
    });
  }

  // Ouvrir le modal pour signaler la fin de garde
  openFinGardeModal(): void {
    if (!this.todayGuard || !this.todayGuard.id) {
      this.showToast('Aucune garde en cours aujourd\'hui.', 'warning');
      return;
    }
    
    // Vérifier si un rapport a déjà été soumis
    if (this.rapportSoumis()) {
      this.showToast('Le rapport de fin de garde a déjà été soumis pour cette garde.', 'warning');
      return;
    }
    
    // Initialiser l'heure avec l'heure actuelle
    const now = new Date();
    this.finGardeHeure = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    this.finGardeCommentaire = '';
    // Réinitialiser les champs du rapport
    this.rapportEtatGarde = 'normale';
    this.rapportObservations = '';
    this.rapportSignalementIncident = 'non';
    this.showFinGardeModal = true;
  }

  // Fermer le modal de fin de garde
  closeFinGardeModal(): void {
    this.showFinGardeModal = false;
    this.finGardeCommentaire = '';
    this.finGardeHeure = '';
    this.rapportEtatGarde = 'normale';
    this.rapportObservations = '';
    this.rapportSignalementIncident = 'non';
  }

  // Confirmer le signalement de fin de garde
  confirmFinGarde(): void {
    if (!this.todayGuard || !this.todayGuard.id) {
      return;
    }

    const gardeId = parseInt(this.todayGuard.id);
    if (isNaN(gardeId)) {
      this.showToast('Erreur : ID de garde invalide.', 'error');
      return;
    }

    // Validation : les observations sont requises si un incident est signalé
    if (this.rapportSignalementIncident === 'oui' && !this.rapportObservations.trim()) {
      this.showToast('Veuillez remplir les observations lorsque vous signalez un incident.', 'warning');
      return;
    }

    this.loadingFinGarde.set(true);
    this.gardeService.signalerFinGarde(
      gardeId,
      this.finGardeCommentaire.trim() || undefined,
      this.finGardeHeure || undefined,
      {
        etatGarde: this.rapportEtatGarde,
        observations: this.rapportObservations.trim(),
        signalementIncident: this.rapportSignalementIncident === 'oui',
      }
    ).subscribe({
      next: () => {
        // Stocker les données du rapport dans localStorage pour la page des rapports
        const rapportData = {
          etatGarde: this.rapportEtatGarde,
          observations: this.rapportObservations.trim(),
          signalementIncident: this.rapportSignalementIncident === 'oui',
          heureSoumission: new Date().toISOString(),
          heureFinEffective: this.finGardeHeure,
        };
        localStorage.setItem(`rapport_${gardeId}`, JSON.stringify(rapportData));
        
        this.showToast('Rapport de fin de garde soumis avec succès. Le chef de poste et l\'admin ont été notifiés.', 'success');
        this.closeFinGardeModal();
        this.loadingFinGarde.set(false);
        // Recharger les gardes pour mettre à jour l'affichage
        this.loadGardes();
      },
      error: (err) => {
        console.error('Erreur lors du signalement de fin de garde:', err);
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors du signalement de fin de garde.';
        this.showToast(errorMessage, 'error');
        this.loadingFinGarde.set(false);
      }
    });
  }

  // Ouvrir le modal pour signaler un imprévu
  openImprevuModal(): void {
    if (!this.todayGuard || !this.todayGuard.id) {
      this.showToast('Aucune garde en cours aujourd\'hui.', 'warning');
      return;
    }
    
    // Vérifier si un rapport a déjà été soumis
    if (this.rapportSoumis()) {
      this.showToast('Le rapport de fin de garde a déjà été soumis. Vous ne pouvez plus signaler d\'imprévu pour cette garde.', 'warning');
      return;
    }
    
    this.imprevuType = 'autre';
    this.imprevuCommentaire = '';
    this.showImprevuModal = true;
  }

  // Fermer le modal d'imprévu
  closeImprevuModal(): void {
    this.showImprevuModal = false;
    this.imprevuType = 'autre';
    this.imprevuCommentaire = '';
  }

  // Confirmer le signalement d'imprévu
  confirmImprevu(): void {
    if (!this.todayGuard || !this.todayGuard.id) {
      return;
    }

    if (!this.imprevuCommentaire.trim() || this.imprevuCommentaire.trim().length < 10) {
      this.showToast('Le commentaire doit contenir au moins 10 caractères.', 'warning');
      return;
    }

    const gardeId = parseInt(this.todayGuard.id);
    if (isNaN(gardeId)) {
      this.showToast('Erreur : ID de garde invalide.', 'error');
      return;
    }

    this.loadingImprevu.set(true);
    this.gardeService.signalerImprevu(
      gardeId,
      this.imprevuType,
      this.imprevuCommentaire.trim()
    ).subscribe({
      next: (response) => {
        this.showToast(`Imprévu signalé avec succès (${response.typeLabel}). Le chef de poste et l'admin ont été notifiés.`, 'success');
        this.closeImprevuModal();
        this.loadingImprevu.set(false);
        // Recharger les gardes pour mettre à jour l'affichage
        this.loadGardes();
      },
      error: (err) => {
        console.error('Erreur lors du signalement d\'imprévu:', err);
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors du signalement d\'imprévu.';
        this.showToast(errorMessage, 'error');
        this.loadingImprevu.set(false);
      }
    });
  }

  // Obtenir la date et heure actuelle formatée
  get currentDateTime(): string {
    const now = new Date();
    const day = now.getDate().toString().padStart(2, '0');
    const month = (now.getMonth() + 1).toString().padStart(2, '0');
    const year = now.getFullYear();
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    return `${day}/${month}/${year} à ${hours}:${minutes}`;
  }

  // Afficher un toast
  private showToast(message: string, type: 'error' | 'success' | 'warning') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 5000);
  }
}
