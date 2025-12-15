import { Component, OnInit } from '@angular/core';
import { CommonModule, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';

@Component({
  selector: 'app-modification-garde',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIf, NgFor, RouterModule],
  templateUrl: './modification-garde.html',
  styleUrl: './modification-garde.css',
})
export class ModificationGarde implements OnInit {
  garde: any | null = null;
  agents: any[] = [];
  selectedRemplacant: any = null;
  historique: any[] = [];

  constructor(private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    const id = this.route.snapshot.queryParamMap.get('id');
    // Mock loading: in real app, replace with service call to load garde by id
    this.agents = [
      { id: 'a1', prenom: 'Cheikh', nom: 'Ndour', grade: 'Soldat' },
      { id: 'a2', prenom: 'Ibrahima', nom: 'Sarr', grade: 'Soldat' },
      { id: 'a3', prenom: 'Mouhamed', nom: 'Diouf', grade: 'Caporal' },
    ];

    this.historique = [
      { action: 'Création', date: new Date(Date.now() - 1000 * 60 * 60), details: 'Garde créée par planification' },
    ];

    if (id) {
      // Minimal mock garde matching fields used by template
      this.garde = {
        id,
        matricule: 'MT-????',
        prenom: 'N/A',
        nom: 'N/A',
        grade: 'N/A',
        fonctionJour: 'N/A',
        heurePrevue: '—',
        statut: 'Prévu',
      };
      // In a real app, fetch the garde and historique from API here
    }
  }

  reaffecter(): void {
    if (!this.garde) return;
    if (!this.selectedRemplacant) {
      alert('Veuillez choisir un militaire pour la réaffectation.');
      return;
    }

    const agent = this.agents.find((a) => a.id === this.selectedRemplacant);
    const remplacantLabel = agent ? `${agent.prenom} ${agent.nom} (${agent.grade})` : String(this.selectedRemplacant);

    // Update garde locally (replace with API call in real app)
    this.garde.statut = 'Remplacé';
    this.garde.commentaire = `Réaffecté à ${remplacantLabel}`;

    // Add historique entry
    this.historique = [
      {
        action: 'Réaffectation',
        date: new Date(),
        details: `Garde réaffectée à ${remplacantLabel}`,
      },
      ...this.historique,
    ].slice(0, 10);

    // Optionally navigate back to the list or keep on page
    alert('Réaffectation enregistrée (simulation).');
  }
}
