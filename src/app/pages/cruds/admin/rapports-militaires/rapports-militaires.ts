import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, NgFor, NgIf, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GardeService, Garde, CommentaireGarde } from '../../../../services/garde.service';
import { AuthService } from '../../../../services/auth.service';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-rapports-militaires-admin',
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
    chefPosteNom?: string;
    chefPostePrenom?: string;
  }> = [];
  
  loading = false;
  loadingDetails = signal<number | null>(null);
  
  // Filtres
  filterMilitaire = '';
  filterDateFrom = '';
  filterDateTo = '';
  filterEtat = '';
  filterIncident = '';
  filterPoste = '';
  
  // Détails d'un rapport
  selectedRapport: any = null;
  showDetailsModal = false;
  
  // Toast
  toastMessage = signal<string | null>(null);
  toastType = signal<'error' | 'success' | 'warning'>('error');

  private gardeService = inject(GardeService);
  private authService = inject(AuthService);
  private http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  ngOnInit(): void {
    this.loadRapports();
  }

  loadRapports() {
    this.loading = true;
    const currentUser = this.authService.currentUser();
    
    if (!currentUser || !currentUser.id || currentUser.role !== 'admin') {
      console.error('Utilisateur non autorisé ou non connecté');
      this.loading = false;
      return;
    }

    // Récupérer toutes les gardes avec rapports (admin voit tout)
    let params = new HttpParams()
      .set('per_page', '200')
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
          chefPosteNom: garde.chefPoste?.nom || garde.militaire?.chefPoste?.nom || '',
          chefPostePrenom: garde.chefPoste?.prenom || garde.militaire?.chefPoste?.prenom || '',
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
      if (this.filterPoste && !r.posteNom.toLowerCase().includes(this.filterPoste.toLowerCase())) {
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

  private showToast(message: string, type: 'error' | 'success' | 'warning') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 5000);
  }
}
