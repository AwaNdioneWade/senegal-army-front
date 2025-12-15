import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TableDynamic } from '../../../../shared/table-dynamic/table-dynamic';
import { Poste, PostesService } from '../../../../services/postes.service';
import { ChefsPostesService } from '../../../../services/chefs-postes.service';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-postes-admin',
  standalone: true,
  imports: [CommonModule, TableDynamic],
  templateUrl: './postes-admin.html',
  styleUrl: './postes-admin.css',
})
export class PostesAdmin implements OnInit {

  loading = signal<boolean>(false);
  data = signal<Poste[]>([]);
  toastMessage = signal<string | null>(null);
  toastType = signal<'success' | 'error'>('success');

  // Filtres
  filterStatut = signal<string>(''); // '', 'actif', 'inactif'
  filterType = signal<string>(''); // '', 'monovalent', 'polyvalent'

  constructor(
    private readonly postes: PostesService,
    private readonly chefsPostes: ChefsPostesService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.refresh();
  }

  refresh() {
    this.loading.set(true);
    forkJoin({
      postes: this.postes.listAll(),
      chefs: this.chefsPostes.listAll(),
    }).subscribe({
      next: ({ postes, chefs }) => {
        // Enrichir avec le nombre de militaires affectés et le chef de poste
        const enriched = postes.map(p => {
          const chef = p.chefPosteId ? chefs.find(c => c.id === p.chefPosteId) : null;
          return {
            ...p,
            militairesCount: this.postes.getMilitairesCount(p.id),
            chefPosteNom: chef ? `${chef.nom} ${chef.prenom}` : '',
          };
        });
        this.data.set(enriched);
      },
      error: () => this.notify('Erreur de chargement', 'error'),
      complete: () => this.loading.set(false),
    });
  }

  // Handlers actions table
  onEdit(item: Poste) {
    this.router.navigate(['/dashboard', 'poste', 'edit', item.id]);
  }

  onRemove(item: Poste) {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce poste ?')) {
      return;
    }
    this.postes.remove(item.id).subscribe({
      next: () => {
        this.notify('Poste supprimé', 'success');
        this.refresh();
      },
      error: (e) => this.notify(e.message || 'Suppression impossible', 'error'),
    });
  }

  onView(item: Poste) {
    this.router.navigate(['/dashboard', 'poste', 'view', item.id]);
  }

  // Ajout d'un nouveau poste via le formulaire dynamique
  addQuick() {
    this.router.navigate(['/dashboard', 'poste', 'edit', 'new']);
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
    a.download = 'postes.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  // Filtrage côté client
  get filteredData(): Poste[] {
    const statut = this.filterStatut();
    const type = this.filterType();

    return this.data().filter(row => {
      const okStatut = !statut || row.statut === statut;
      const okType = !type || row.type === type;
      return okStatut && okType;
    });
  }

  private notify(message: string, type: 'success' | 'error') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 2000);
  }
}
