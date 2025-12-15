import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TableDynamic } from '../../../../shared/table-dynamic/table-dynamic';
import { MILITAIRE_STATUTS, Militaire, MilitaireService } from '../../../../services/militaire.service';
import { ChefsPostesService } from '../../../../services/chefs-postes.service';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-militaires-admin',
  standalone: true,
  imports: [CommonModule, TableDynamic],
  templateUrl: './militaires.html',
  styleUrl: './militaires.css',
})
export class MilitairesAdminComponent implements OnInit {

  loading = signal<boolean>(false);
  data = signal<Militaire[]>([]);
  toastMessage = signal<string | null>(null);
  toastType = signal<'success' | 'error'>('success');

  // Filtres bonus
  filterPoste = signal<string>('');
  filterGrade = signal<string>('');
  filterUnite = signal<string>('');
  filterStatut = signal<string>(''); // '', 'Présent', 'Absent', etc.
  filterStatutCompte = signal<string>(''); // '', 'actif', 'inactif'
  filterChefPoste = signal<string>('');
  statuts = signal<string[]>(MILITAIRE_STATUTS);

  // Données enrichies avec chef de poste
  private militairesEnriched: Array<Militaire & { chefPosteNom?: string }> = [];

  constructor(
    private readonly militaires: MilitaireService,
    private readonly chefsPostes: ChefsPostesService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.refresh();
  }

  refresh() {
    this.loading.set(true);
    forkJoin({
      militaires: this.militaires.listAll(),
      chefs: this.chefsPostes.listAll(),
    }).subscribe({
      next: ({ militaires, chefs }) => {
        // Enrichir avec le nom du chef de poste
        const enriched = militaires.map(m => {
          const chef = m.chefPosteId ? chefs.find(c => c.id === m.chefPosteId) : null;
          return {
            ...m,
            chefPosteNom: chef ? `${chef.nom} ${chef.prenom}` : '',
          };
        });
        this.militairesEnriched = enriched;
        this.data.set(enriched);
      },
      error: (err) => {
        const errorMessage = err?.error?.message || err?.message || 'Erreur lors du chargement des militaires';
        this.notify(errorMessage, 'error');
      },
      complete: () => this.loading.set(false),
    });
  }

  // Handlers actions table
  onEdit(item: Militaire) {
    // Navigation vers le formulaire dynamique pour édition
    this.router.navigate(['/dashboard', 'militaire', 'edit', item.id]);
  }

  onRemove(item: Militaire) {
    this.militaires.remove(item.id).subscribe({
      next: () => {
        this.notify('Militaire désactivé (archivé)', 'success');
        this.refresh();
      },
      error: (e) => this.notify(e.message || 'Désactivation impossible', 'error'),
    });
  }

  onView(item: Militaire) {
    // Navigation vers le formulaire dynamique en mode lecture seule
    this.router.navigate(['/dashboard', 'militaire', 'view', item.id]);
  }

  // Ajout d'un nouveau militaire via le formulaire dynamique
  addQuick() {
    this.router.navigate(['/dashboard', 'militaire', 'edit', 'new']);
  }

  // Export CSV simple
  exportCsv() {
    const rows = this.data();
    if (!rows.length) return;
    const cols = Object.keys(rows[0]);
    const csv = [
      cols.join(','),
      ...rows.map(r => cols.map(c => JSON.stringify((r as any)[c] ?? '')).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'militaires.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  // Filtrage côté client (bonus)
  get filteredData(): Militaire[] {
    const poste = this.filterPoste().toLowerCase().trim();
    const grade = this.filterGrade().toLowerCase().trim();
    const unite = this.filterUnite().toLowerCase().trim();
    const statut = this.filterStatut();
    const statutCompte = this.filterStatutCompte();
    const chefPoste = this.filterChefPoste().toLowerCase().trim();

    return this.data().filter(row => {
      // Filtre par matricule ou nom (combinaison)
      const okPoste = !poste || 
        (row.posteAffectation ?? '').toLowerCase().includes(poste) ||
        (row.matricule ?? '').toLowerCase().includes(poste) ||
        (row.nom ?? '').toLowerCase().includes(poste) ||
        (row.prenom ?? '').toLowerCase().includes(poste);
      const okGrade = !grade || (row.grade ?? '').toLowerCase().includes(grade);
      const okUnite = !unite || (row.unite ?? '').toLowerCase().includes(unite);
      const okStatut = !statut || (row.statut ?? '') === statut;
      const okStatutCompte = !statutCompte || (row.statutCompte ?? (row.actif ? 'actif' : 'inactif')) === statutCompte;
      const okChefPoste = !chefPoste || ((row as any).chefPosteNom ?? '').toLowerCase().includes(chefPoste);
      return okPoste && okGrade && okUnite && okStatut && okStatutCompte && okChefPoste;
    });
  }

  private notify(message: string, type: 'success' | 'error') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 2000);
  }
}
