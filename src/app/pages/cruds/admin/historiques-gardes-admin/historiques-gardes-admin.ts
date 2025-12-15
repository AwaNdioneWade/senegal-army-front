import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TableDynamic } from '../../../../shared/table-dynamic/table-dynamic';
import { GardeService, Garde, GARDE_STATUTS, GARDE_STATUTS_API, CommentaireGarde } from '../../../../services/garde.service';
import { MilitaireService } from '../../../../services/militaire.service';
import { ChefsPostesService } from '../../../../services/chefs-postes.service';
import { PostesService } from '../../../../services/postes.service';
import { forkJoin, Observable } from 'rxjs';

@Component({
  selector: 'app-historique-admin',
  standalone: true,
  imports: [CommonModule, TableDynamic],
  templateUrl: './historiques-gardes-admin.html',
  styleUrl: './historiques-gardes-admin.css',
})
export class HistoriqueAdminComponent implements OnInit {

  loading = signal<boolean>(false);
  data = signal<Garde[]>([]);
  toastMessage = signal<string | null>(null);
  toastType = signal<'success' | 'error'>('success');

  // Filtres
  filterDateDebut = signal<string>('');
  filterDateFin = signal<string>('');
  filterPoste = signal<string>('');
  filterMilitaire = signal<string>('');
  filterChefPoste = signal<string>('');
  filterStatut = signal<string>(''); // '', 'Présent', 'Absent', etc.

  // Données pour les filtres
  militaires: any[] = [];
  postes: any[] = [];
  chefsPostes: any[] = [];
  statuts = signal<string[]>(GARDE_STATUTS_API); // Utiliser les statuts de l'API pour le filtre

  // Statistiques
  statistiques = computed(() => {
    const filtered = this.filteredData;
    return this.gardeService.getStatistiques(filtered);
  });

  // Garde sélectionnée pour détails
  selectedGarde = signal<Garde | null>(null);
  showDetailModal = signal<boolean>(false);
  commentaireAdmin = signal<string>('');
  nouveauCommentaire = signal<string>('');

  constructor(
    private readonly gardeService: GardeService,
    private readonly militairesService: MilitaireService,
    private readonly chefsPostesService: ChefsPostesService,
    private readonly postesService: PostesService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.refresh();
  }

  refresh() {
    this.loading.set(true);
    forkJoin({
      gardes: this.gardeService.listAll(),
      militaires: this.militairesService.listAll(),
      postes: this.postesService.listAll(),
      chefs: this.chefsPostesService.listAll(),
    }).subscribe({
      next: ({ gardes, militaires, postes, chefs }) => {
        this.data.set(gardes);
        this.militaires = militaires;
        this.postes = postes;
        this.chefsPostes = chefs;
      },
      error: () => this.notify('Erreur de chargement', 'error'),
      complete: () => this.loading.set(false),
    });
  }

  // Filtrage côté client
  get filteredData(): Garde[] {
    let filtered = this.data();

    // Filtre par date
    const dateDebut = this.filterDateDebut();
    const dateFin = this.filterDateFin();
    if (dateDebut) {
      filtered = filtered.filter(g => g.dateGarde >= dateDebut);
    }
    if (dateFin) {
      filtered = filtered.filter(g => g.dateGarde <= dateFin);
    }

    // Filtre par poste
    const poste = this.filterPoste().toLowerCase().trim();
    if (poste) {
      filtered = filtered.filter(g => g.posteNom.toLowerCase().includes(poste));
    }

    // Filtre par militaire
    const militaire = this.filterMilitaire().toLowerCase().trim();
    if (militaire) {
      filtered = filtered.filter(g =>
        g.militaireNom.toLowerCase().includes(militaire) ||
        g.militairePrenom.toLowerCase().includes(militaire) ||
        g.militaireMatricule.toLowerCase().includes(militaire)
      );
    }

    // Filtre par chef de poste
    const chefPoste = this.filterChefPoste().toLowerCase().trim();
    if (chefPoste) {
      filtered = filtered.filter(g =>
        (g.chefPosteNom || '').toLowerCase().includes(chefPoste)
      );
    }

    // Filtre par statut (mapper le statut de l'API vers le statut du frontend)
    const statut = this.filterStatut();
    if (statut) {
      // Mapper le statut de l'API vers le statut du frontend pour la comparaison
      const statutMapped = this.mapStatutForFilter(statut);
      filtered = filtered.filter(g => {
        // Comparer avec le statut mappé ou le statut original
        return g.statut === statutMapped || 
               (statut === 'Prévu' && g.statut === 'Non commencé') ||
               (statut === 'Remplacé' && g.statut === 'Absent') ||
               (statut === 'Fin de garde validée' && g.statut === 'Présent');
      });
    }

    // Trier par date décroissante (plus récent en premier)
    return filtered.sort((a, b) => b.dateGarde.localeCompare(a.dateGarde));
  }

  // Action: Voir détails (ouvre le modal ou navigue vers la route de preview)
  onView(item: Garde) {
    // Charger les données complètes depuis l'API
    this.gardeService.findById(item.id).subscribe({
      next: (garde) => {
        if (garde) {
          this.selectedGarde.set(garde);
          this.commentaireAdmin.set(garde.commentaireAdmin || '');
          this.showDetailModal.set(true);
        } else {
          // Si la garde n'est pas trouvée, utiliser les données de l'item
          this.selectedGarde.set(item);
          this.commentaireAdmin.set(item.commentaireAdmin || '');
          this.showDetailModal.set(true);
        }
      },
      error: (err) => {
        console.error('Erreur lors du chargement des détails de la garde:', err);
        // Utiliser les données de l'item en cas d'erreur
        this.selectedGarde.set(item);
        this.commentaireAdmin.set(item.commentaireAdmin || '');
        this.showDetailModal.set(true);
      },
    });
  }
  
  // Navigation vers la route de preview (optionnel)
  navigateToPreview(gardeId: number) {
    this.router.navigate(['/dashboard'], { 
      queryParams: { 
        entity: 'garde', 
        id: gardeId, 
        mode: 'view' 
      } 
    });
  }

  // Action: Exporter CSV
  exportCsv() {
    const rows = this.filteredData;
    if (!rows.length) {
      this.notify('Aucune donnée à exporter', 'error');
      return;
    }

    const cols = [
      'Date',
      'Matricule',
      'Nom',
      'Prénom',
      'Grade',
      'Poste',
      'Chef de poste',
      'Heure début',
      'Heure fin',
      'Heure début effective',
      'Heure fin effective',
      'Statut',
      'Remarques',
      'Incidents',
    ];

    const csv = [
      cols.join(','),
      ...rows.map((r: Garde) => [
        r.dateGarde,
        r.militaireMatricule,
        r.militaireNom,
        r.militairePrenom,
        r.militaireGrade || '',
        r.posteNom,
        r.chefPosteNom || '',
        r.heureDebut,
        r.heureFin,
        r.heureDebutEffective || '',
        r.heureFinEffective || '',
        r.statut,
        (r.remarques || '').replace(/,/g, ';'),
        (r.incidents || '').replace(/,/g, ';'),
      ].map((v: any) => JSON.stringify(v ?? '')).join(',')),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `historique-gardes-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.notify('Export CSV réussi', 'success');
  }

  // Enregistrer tous les commentaires (admin et nouveau commentaire)
  saveCommentaireAdmin() {
    const garde = this.selectedGarde();
    if (!garde) return;

    const commentaireAdmin = this.commentaireAdmin().trim();
    const nouveauCommentaire = this.nouveauCommentaire().trim();
    
    // Vérifier qu'au moins un commentaire est rempli
    if (!commentaireAdmin && !nouveauCommentaire) {
      this.notify('Veuillez remplir au moins un commentaire', 'error');
      return;
    }

    // Tableau pour stocker les observables
    const observables: Observable<any>[] = [];
    const messages: string[] = [];

    // Enregistrer le nouveau commentaire s'il y en a un
    if (nouveauCommentaire) {
      observables.push(this.gardeService.addCommentaire(garde.id, nouveauCommentaire));
      messages.push('Nouveau commentaire');
    }

    // Enregistrer le commentaire admin s'il y en a un
    if (commentaireAdmin) {
      observables.push(this.gardeService.addCommentaireAdmin(garde.id, commentaireAdmin));
      messages.push('Commentaire admin');
    }

    // Exécuter tous les enregistrements en parallèle
    if (observables.length > 0) {
      forkJoin(observables).subscribe({
        next: (results) => {
          // Recharger les données de la garde pour avoir les commentaires à jour
          this.gardeService.findById(garde.id).subscribe({
            next: (gardeUpdated) => {
              if (gardeUpdated) {
                this.selectedGarde.set(gardeUpdated);
                this.data.set(this.data().map(g => 
                  g.id === garde.id ? gardeUpdated : g
                ));
              }
            },
          });

          const message = messages.length > 1 
            ? `${messages.join(' et ')} enregistrés avec succès`
            : `${messages[0]} enregistré avec succès`;
          
          this.notify(message, 'success');
          this.nouveauCommentaire.set('');
          // Ne pas fermer le modal pour permettre d'ajouter d'autres commentaires
        },
        error: (e) => {
          this.notify(e.message || 'Erreur lors de l\'enregistrement', 'error');
        },
      });
    }
  }

  closeDetailModal() {
    this.showDetailModal.set(false);
    this.selectedGarde.set(null);
    this.commentaireAdmin.set('');
    this.nouveauCommentaire.set('');
  }

  // Ajouter un commentaire à la garde
  addCommentaire() {
    const garde = this.selectedGarde();
    if (!garde) return;

    const commentaire = this.nouveauCommentaire().trim();
    if (!commentaire) {
      this.notify('Le commentaire ne peut pas être vide', 'error');
      return;
    }

    this.gardeService.addCommentaire(garde.id, commentaire).subscribe({
      next: (nouveauCommentaire) => {
        // Ajouter le commentaire à la liste
        const gardeActuelle = this.selectedGarde();
        if (gardeActuelle) {
          const commentaires = gardeActuelle.commentaires || [];
          commentaires.push(nouveauCommentaire);
          this.selectedGarde.set({
            ...gardeActuelle,
            commentaires: commentaires,
          });
          // Mettre à jour aussi dans la liste principale
          this.data.set(this.data().map(g => 
            g.id === garde.id 
              ? { ...g, commentaires: commentaires }
              : g
          ));
        }
        this.nouveauCommentaire.set('');
        this.notify('Commentaire ajouté avec succès', 'success');
      },
      error: (e) => {
        this.notify(e.message || 'Erreur lors de l\'ajout du commentaire', 'error');
      },
    });
  }

  private notify(message: string, type: 'success' | 'error') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 3000);
  }

  // Mapper le statut de l'API vers le statut du frontend pour le filtre
  private mapStatutForFilter(statut: string): GardeStatut {
    const statutsMap: Record<string, GardeStatut> = {
      'Présent': 'Présent',
      'Absent': 'Absent',
      'En retard': 'En retard',
      'Prévu': 'Non commencé',
      'Non commencé': 'Non commencé',
      'Remplacé': 'Absent',
      'Fin de garde validée': 'Présent',
    };
    return statutsMap[statut] || 'Non commencé';
  }
}

// Type helper pour les statuts
type GardeStatut = 'Présent' | 'Absent' | 'En retard' | 'Non commencé';