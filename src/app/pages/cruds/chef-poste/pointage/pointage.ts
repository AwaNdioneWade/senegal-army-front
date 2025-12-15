import { Component, OnInit, inject } from '@angular/core';
import { CommonModule, NgFor, NgIf, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GardeDayService, Garde } from '../../../../services/garde-day.service';
import { AuthService } from '../../../../services/auth.service';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';

type PresenceStatut = 'Prévu' | 'Présent' | 'En retard' | 'Absent' | 'Remplacé' | 'En pause' | 'Fin de garde validée' | 'Non pointé';

@Component({
  selector: 'app-pointage',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIf, NgFor, NgClass],
  templateUrl: './pointage.html',
  styleUrl: './pointage.css',
})
export class Pointage implements OnInit {
  gardes: Array<any> = [];
  loading = false;
  // Simulated current chef matricule to prevent self-pointing (replace with real auth in future)
  currentChefMatricule = 'MT-CHEF-001';
  // Toast state
  toastMessage: string | null = null;
  toastType: 'success' | 'error' | 'warning' = 'success';

  // Modal state (confirm / input)
  modalVisible = false;
  modalType: 'confirm' | 'input' | null = null;
  modalTitle = '';
  modalMessage = '';
  modalInputValue: string = '';
  private modalCallback: ((result: any) => void) | null = null;

  private gardeService = inject(GardeDayService);
  private authService = inject(AuthService);
  private http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  constructor() {}

  ngOnInit(): void {
    this.loadGardes();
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
          fonctionJour: garde.fonctionJour || null,
          heurePrevue: garde.heureDebut || garde.heurePrevue || null, // Heure prévue début
          heurePrevueFin: garde.heureFin || null, // Heure prévue fin
          heureArrivee: garde.heureDebutEffective || garde.heureArrivee || null, // Heure réelle début
          heureFin: garde.heureFinEffective || null, // Heure réelle fin
          statut: garde.statut || 'Prévu',
          commentaire: garde.commentaire || garde.remarques || null,
          militaireId: garde.militaireId,
          posteId: garde.posteId,
          dateGarde: garde.dateGarde,
        }));
        this.loading = false;
      },
      error: (err) => {
        console.error('Erreur lors du chargement des gardes:', err);
        this.showToast('Erreur lors du chargement des gardes', 'error');
        this.loading = false;
      }
    });
  }

  get total(): number {
    return this.gardes.length;
  }

  get presentCount(): number {
    return this.gardes.filter(g => g.statut === 'Présent').length;
  }

  get retardCount(): number {
    return this.gardes.filter(g => g.statut === 'En retard').length;
  }

  get absentCount(): number {
    return this.gardes.filter(g => g.statut === 'Absent').length;
  }

  get finCount(): number {
    return this.gardes.filter(g => g.statut === 'Fin de garde validée').length;
  }

  // Prevent a military from self-pointing: simple check against matricule
  isSelf(garde: any): boolean {
    return garde.matricule === this.currentChefMatricule;
  }

  pointerArrivee(garde: any) {
    if (this.isSelf(garde)) {
      this.showToast('Opération interdite : un militaire ne peut pas se pointer lui-même.', 'error');
      return;
    }
    
    const heureArrivee = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const gardeId = typeof garde.id === 'string' ? Number(garde.id) : garde.id;
    
    if (isNaN(gardeId)) {
      this.showToast('ID de garde invalide', 'error');
      return;
    }
    
    const payload: any = {
      heureArrivee: heureArrivee, // Utiliser le champ réel de la base de données
      statut: 'Présent'
    };
    
    // Comparer avec l'heure prévue pour déterminer si c'est en retard
    if (garde.heurePrevue && heureArrivee > garde.heurePrevue) {
      payload.statut = 'En retard';
    }
    
    this.gardeService.updateGarde(gardeId, payload).subscribe({
      next: (upd) => {
        if (upd) {
          garde.heureArrivee = upd.heureArrivee || heureArrivee;
          garde.statut = upd.statut || 'Présent';
        }
        this.showToast(`${garde.prenom} ${garde.nom} pointé arrivé à ${heureArrivee}`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors du pointage d\'arrivée:', err);
        this.showToast('Erreur lors du pointage d\'arrivée', 'error');
      }
    });
  }

  pointerDepart(garde: any) {
    if (this.isSelf(garde)) {
      this.showToast('Opération interdite : un militaire ne peut pas se pointer lui-même.', 'error');
      return;
    }
    
    const heureFin = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const gardeId = typeof garde.id === 'string' ? Number(garde.id) : garde.id;
    
    if (isNaN(gardeId)) {
      this.showToast('ID de garde invalide', 'error');
      return;
    }
    
    const payload: any = {
      statut: 'Fin de garde validée',
      commentaire: garde.commentaire 
        ? `${garde.commentaire}\nFin de garde effective : ${heureFin}` 
        : `Fin de garde effective : ${heureFin}`
    };
    
    this.gardeService.updateGarde(gardeId, payload).subscribe({
      next: (upd) => {
        if (upd) {
          garde.heureFin = heureFin; // Conserver la valeur saisie
          garde.statut = upd.statut || 'Fin de garde validée';
          garde.commentaire = upd.commentaire || payload.commentaire;
        }
        this.showToast(`${garde.prenom} ${garde.nom} fin de garde enregistrée à ${heureFin}`, 'success');
      },
      error: (err) => {
        console.error('Erreur lors du pointage de départ:', err);
        this.showToast('Erreur lors du pointage de départ', 'error');
      }
    });
  }

  declarerAbsent(garde: any) {
    if (this.isSelf(garde)) {
      this.showToast('Opération interdite : un militaire ne peut pas se pointer lui-même.', 'error');
      return;
    }
    
    const name = `${garde.prenom} ${garde.nom}`;
    this.openConfirm(`Déclarer ${name} comme absent ?`, (confirmed: boolean) => {
      if (!confirmed) return;
      
      // Demander une remarque optionnelle
      this.openInput('Remarque (optionnelle)', '', (remarque: string | null) => {
        const gardeId = typeof garde.id === 'string' ? Number(garde.id) : garde.id;
        
        if (isNaN(gardeId)) {
          this.showToast('ID de garde invalide', 'error');
          return;
        }
        
        const payload: any = {
          statut: 'Absent'
        };
        
        if (remarque && remarque.trim()) {
          payload.commentaire = garde.commentaire 
            ? `${garde.commentaire}\nAbsence : ${remarque}` 
            : `Absence : ${remarque}`;
        }
        
        this.gardeService.updateGarde(gardeId, payload).subscribe({
          next: (upd) => {
            if (upd) {
              garde.statut = upd.statut || 'Absent';
              garde.commentaire = upd.commentaire || payload.commentaire || garde.commentaire;
            }
            this.showToast(`${name} déclaré absent`, 'success');
          },
          error: (err) => {
            console.error('Erreur lors de la déclaration d\'absence:', err);
            this.showToast('Erreur lors de la déclaration d\'absence', 'error');
          }
        });
      });
    });
  }

  ajouterRemarque(garde: any) {
    this.openInput('Remarque pour le militaire', garde.commentaire || '', (remark: string | null) => {
      if (remark === null) return;
      
      const gardeId = typeof garde.id === 'string' ? Number(garde.id) : garde.id;
      
      if (isNaN(gardeId)) {
        this.showToast('ID de garde invalide', 'error');
        return;
      }
      
      this.gardeService.updateGarde(gardeId, { commentaire: remark }).subscribe({
        next: (upd) => {
          if (upd) {
            garde.commentaire = upd.commentaire || remark;
          } else {
            garde.commentaire = remark;
          }
          this.showToast('Remarque enregistrée', 'success');
        },
        error: (err) => {
          console.error('Erreur lors de l\'enregistrement de la remarque:', err);
          this.showToast('Erreur lors de l\'enregistrement de la remarque', 'error');
        }
      });
    });
  }

  showToast(message: string, type: 'success' | 'error' | 'warning' = 'success') {
    try {
      // eslint-disable-next-line no-console
      console.log(`[${type}] ${message}`);
    } catch (e) {}
    this.toastMessage = message;
    this.toastType = type;
    setTimeout(() => (this.toastMessage = null), 3000);
  }

  // Modal helpers
  openConfirm(message: string, cb: (confirmed: boolean) => void) {
    this.modalType = 'confirm';
    this.modalTitle = 'Confirmation';
    this.modalMessage = message;
    this.modalInputValue = '';
    this.modalCallback = (res: any) => cb(!!res);
    this.modalVisible = true;
  }

  openInput(title: string, defaultValue: string, cb: (value: string | null) => void) {
    this.modalType = 'input';
    this.modalTitle = title;
    this.modalMessage = '';
    this.modalInputValue = defaultValue ?? '';
    this.modalCallback = (res: any) => cb(res === undefined ? null : res);
    this.modalVisible = true;
  }

  modalConfirm() {
    if (this.modalCallback) {
      if (this.modalType === 'input') {
        this.modalCallback(this.modalInputValue);
      } else {
        this.modalCallback(true);
      }
    }
    this.closeModal();
  }

  modalCancel() {
    if (this.modalCallback) {
      if (this.modalType === 'input') {
        this.modalCallback(null);
      } else {
        this.modalCallback(false);
      }
    }
    this.closeModal();
  }

  private closeModal() {
    this.modalVisible = false;
    this.modalType = null;
    this.modalCallback = null;
    this.modalInputValue = '';
    this.modalMessage = '';
    this.modalTitle = '';
  }

  onActionSelect(event: Event, garde: any) {
    const sel = event.target as HTMLSelectElement;
    const action = sel.value;
    // reset select to default
    sel.value = '';
    if (!action) return;
    switch (action) {
      case 'arrivee':
        this.pointerArrivee(garde);
        break;
      case 'depart':
        this.pointerDepart(garde);
        break;
      case 'absent':
        this.declarerAbsent(garde);
        break;
      case 'remarque':
        this.ajouterRemarque(garde);
        break;
      default:
        break;
    }
  }

  trackByGarde(_: number, g: any) {
    return g.id;
  }

  updateHeureArrivee(garde: any) {
    if (!garde.heureArrivee) {
      return;
    }
    
    // Calculer le nouveau statut basé sur l'heure prévue
    const payload: any = { 
      heureArrivee: garde.heureArrivee // Utiliser le champ réel de la base de données
    };
    
    if (garde.heurePrevue && garde.heureArrivee) {
      // Comparaison lexicographique fonctionne pour HH:MM
      payload.statut = garde.heureArrivee > garde.heurePrevue ? 'En retard' : 'Présent';
    } else {
      payload.statut = 'Présent';
    }
    
    const gardeId = typeof garde.id === 'string' ? Number(garde.id) : garde.id;
    if (isNaN(gardeId)) {
      this.showToast('ID de garde invalide', 'error');
      return;
    }
    
    this.gardeService.updateGarde(gardeId, payload).subscribe({
      next: (upd) => {
        if (upd) {
          // Mettre à jour les champs mappés
          garde.heureArrivee = upd.heureArrivee || garde.heureArrivee;
          garde.statut = upd.statut || garde.statut;
        }
        this.showToast("Heure d'arrivée mise à jour", 'success');
      },
      error: (err) => {
        console.error('Erreur lors de la mise à jour de l\'heure d\'arrivée:', err);
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }

  updateHeureFin(garde: any) {
    if (!garde.heureFin) {
      return;
    }
    
    // Pour l'heure de fin effective, on va l'ajouter dans le commentaire
    // car le backend ne supporte pas encore heureFinEffective
    const payload: any = {
      statut: 'Fin de garde validée',
      commentaire: garde.commentaire 
        ? `${garde.commentaire}\nFin de garde effective : ${garde.heureFin}`
        : `Fin de garde effective : ${garde.heureFin}`
    };
    
    const gardeId = typeof garde.id === 'string' ? Number(garde.id) : garde.id;
    if (isNaN(gardeId)) {
      this.showToast('ID de garde invalide', 'error');
      return;
    }
    
    this.gardeService.updateGarde(gardeId, payload).subscribe({
      next: (upd) => {
        if (upd) {
          garde.heureFin = garde.heureFin; // Conserver la valeur saisie
          garde.statut = upd.statut || 'Fin de garde validée';
          garde.commentaire = upd.commentaire || payload.commentaire;
        }
        this.showToast("Heure de fin mise à jour", 'success');
      },
      error: (err) => {
        console.error('Erreur lors de la mise à jour de l\'heure de fin:', err);
        this.showToast('Erreur lors de la mise à jour', 'error');
      }
    });
  }
}
