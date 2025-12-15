import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GardeService, Garde } from '../../../../services/garde.service';
import { AuthService, AuthUser } from '../../../../services/auth.service';

interface RapportGarde {
  id: number;
  posteNom: string;
  dateGarde: string;
  heureDebut: string;
  heureFin: string;
  heureFinEffective?: string;
  etatGarde: 'normale' | 'incident_mineur' | 'incident_grave';
  observations?: string;
  signalementIncident: boolean;
  heureSoumissionRapport?: string;
  chefPosteNom?: string;
}

@Component({
  selector: 'app-mes-rapports-militaire',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './mes-rapports-militaire.html',
  styleUrl: './mes-rapports-militaire.css',
})
export class MesRapportsMilitaire implements OnInit {
  private gardeService = inject(GardeService);
  private authService = inject(AuthService);

  rapports: RapportGarde[] = [];
  loading = signal(false);
  selectedRapport: RapportGarde | null = null;
  showDetailModal = signal(false);

  ngOnInit(): void {
    this.loadRapports();
  }

  loadRapports(): void {
    const currentUser: AuthUser | null = this.authService.currentUser();
    if (!currentUser || !currentUser.id) {
      console.error('Utilisateur non connecté');
      return;
    }

    this.loading.set(true);
    
    // Récupérer toutes les gardes du militaire
    this.gardeService.listByMilitaire(currentUser.id).subscribe({
      next: (gardes: Garde[]) => {
        // Filtrer les gardes qui ont un rapport soumis
        // On récupère les gardes terminées avec un rapport (heureFinEffective ou heureSoumissionRapport)
        this.rapports = gardes
          .filter(g => {
            // Vérifier si la garde a un rapport soumis
            // Soit via l'API (heureSoumissionRapport), soit via localStorage, soit si heureFinEffective existe
            const gardeId = g.id.toString();
            const rapportStored = localStorage.getItem(`rapport_${gardeId}`);
            return (g as any).heureSoumissionRapport || rapportStored || g.heureFinEffective || g.statut === 'Présent';
          })
          .map(g => this.mapGardeToRapport(g))
          .filter(r => r.heureSoumissionRapport || r.heureFinEffective) // S'assurer qu'il y a au moins une indication de rapport
          .sort((a, b) => {
            // Trier par date décroissante (plus récent en premier)
            return new Date(b.dateGarde).getTime() - new Date(a.dateGarde).getTime();
          });
        
        this.loading.set(false);
      },
      error: (error: any) => {
        console.error('Erreur lors du chargement des rapports:', error);
        this.loading.set(false);
      }
    });
  }

  private mapGardeToRapport(garde: any): RapportGarde {
    // Les données du rapport peuvent venir de l'API ou de localStorage
    const gardeId = garde.id.toString();
    const rapportStored = localStorage.getItem(`rapport_${gardeId}`);
    let rapportData: any = {};
    
    if (rapportStored) {
      try {
        rapportData = JSON.parse(rapportStored);
      } catch (e) {
        console.error('Erreur lors du parsing du rapport:', e);
      }
    }

    // Utiliser les données de l'API si disponibles, sinon localStorage
    return {
      id: garde.id,
      posteNom: garde.posteNom || 'Poste non défini',
      dateGarde: garde.dateGarde,
      heureDebut: this.formatHeure(garde.heureDebut),
      heureFin: this.formatHeure(garde.heureFin),
      heureFinEffective: garde.heureFinEffective ? this.formatHeure(garde.heureFinEffective) : undefined,
      etatGarde: garde.etatGarde || rapportData.etatGarde || 'normale',
      observations: garde.observations || rapportData.observations || garde.remarques || undefined,
      signalementIncident: garde.signalementIncident !== undefined ? garde.signalementIncident : (rapportData.signalementIncident || false),
      heureSoumissionRapport: garde.heureSoumissionRapport || rapportData.heureSoumission || undefined,
      chefPosteNom: garde.chefPosteNom || 'Non assigné',
    };
  }

  private formatHeure(heure: string): string {
    if (!heure) return '';
    // Si l'heure est au format HH:MM:SS, prendre seulement HH:MM
    if (heure.length >= 5) {
      return heure.substring(0, 5);
    }
    return heure;
  }

  getEtatGardeLabel(etat: string): string {
    const labels: Record<string, string> = {
      'normale': 'Normale',
      'incident_mineur': 'Incident mineur',
      'incident_grave': 'Incident grave',
    };
    return labels[etat] || etat;
  }

  getEtatGardeClass(etat: string): string {
    const classes: Record<string, string> = {
      'normale': 'bg-[#3BB143]/20 text-[#3BB143] border border-[#3BB143]/40',
      'incident_mineur': 'bg-[#F0AD4E]/20 text-[#F0AD4E] border border-[#F0AD4E]/40',
      'incident_grave': 'bg-[#D9534F]/20 text-[#D9534F] border border-[#D9534F]/40',
    };
    return classes[etat] || 'bg-white/10 text-white border border-white/20';
  }

  openDetail(rapport: RapportGarde): void {
    this.selectedRapport = rapport;
    this.showDetailModal.set(true);
  }

  closeDetail(): void {
    this.showDetailModal.set(false);
    this.selectedRapport = null;
  }

  formatDate(date: string): string {
    return new Date(date).toLocaleDateString('fr-FR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }
}
