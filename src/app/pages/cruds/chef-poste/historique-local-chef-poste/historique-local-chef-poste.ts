import { Component } from '@angular/core';
import { CommonModule, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-historique-local-chef-poste',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIf, NgFor],
  templateUrl: './historique-local-chef-poste.html',
  styleUrl: './historique-local-chef-poste.css',
})
export class HistoriqueLocalChefPoste {
  gardes: any[] = [];

  // Filters
  filterFrom: string = '';
  filterTo: string = '';
  filterMilitaire: string = '';
  filterStatus: string = '';
  filterGrade: string = '';

  // Detail modal
  selectedGarde: any | null = null;

  constructor() {
    this.loadMockGardes();
  }

  loadMockGardes() {
    // mock data — in real app replace with service call filtered by current chef's poste
    this.gardes = [
      {
        id: 'g1',
        nom: 'DIALLO',
        prenom: 'Mamadou',
        matricule: 'M-1001',
        grade: 'Caporal',
        fonction: 'Sentinelle',
        date: '2025-11-20',
        heurePrevueDebut: '06:00',
        heureReelleDebut: '06:05',
        heurePrevueFin: '12:00',
        heureReelleFin: '12:00',
        statut: 'En retard',
        remarque: 'Trafic routier',
        chefValide: 'Chef A',
        notifications: [
          { id: 'n1', text: 'Rappel envoyé', date: '2025-11-20T05:50:00Z' }
        ]
      },
      {
        id: 'g2',
        nom: 'SOW',
        prenom: 'Awa',
        matricule: 'M-1002',
        grade: 'Sergent',
        fonction: 'Coordonnatrice',
        date: '2025-11-18',
        heurePrevueDebut: '18:00',
        heureReelleDebut: '18:00',
        heurePrevueFin: '00:00',
        heureReelleFin: null,
        statut: 'Présent',
        remarque: '',
        chefValide: 'Chef B',
        notifications: []
      },
      {
        id: 'g3',
        nom: 'NDOYE',
        prenom: 'Ibrahima',
        matricule: 'M-1003',
        grade: 'Soldat',
        fonction: 'Patrouille',
        date: '2025-11-15',
        heurePrevueDebut: '08:00',
        heureReelleDebut: null,
        heurePrevueFin: '14:00',
        heureReelleFin: null,
        statut: 'Absent',
        remarque: 'Déclaré absent',
        chefValide: 'Chef A',
        notifications: []
      }
    ];
  }

  applyFilters() {
    return this.gardes.filter(g => {
      if (this.filterMilitaire) {
        const q = this.filterMilitaire.toLowerCase();
        if (!(`${g.nom} ${g.prenom}`.toLowerCase().includes(q) || g.matricule.toLowerCase().includes(q))) return false;
      }
      if (this.filterStatus && g.statut !== this.filterStatus) return false;
      if (this.filterGrade && g.grade !== this.filterGrade) return false;
      if (this.filterFrom && new Date(g.date) < new Date(this.filterFrom)) return false;
      if (this.filterTo && new Date(g.date) > new Date(this.filterTo)) return false;
      return true;
    });
  }

  openDetail(g: any) {
    this.selectedGarde = g;
  }

  closeDetail() {
    this.selectedGarde = null;
  }

  trackByGarde(_: number, g: any) {
    return g.id;
  }

  exportPDF() {
    // placeholder — integrate with real export logic
    alert('Export PDF: fonctionnalité à implémenter.');
  }

  exportExcel() {
    console.log('Export Excel with current filters');
    alert('Export Excel: fonctionnalité à implémenter.');
  }
  
  // computed counts for header pills
  get total() {
    return this.gardes.length;
  }

  get presentCount() {
    return this.gardes.filter(g => g.statut === 'Présent').length;
  }

  get retardCount() {
    return this.gardes.filter(g => g.statut === 'En retard').length;
  }

  get absentCount() {
    return this.gardes.filter(g => g.statut === 'Absent').length;
  }

  get finCount() {
    return this.gardes.filter(g => g.statut === 'Fin de garde validée').length;
  }
}
