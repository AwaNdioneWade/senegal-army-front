import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TableDynamic } from '../../../../shared/table-dynamic/table-dynamic';
import { ChefPoste, ChefsPostesService } from '../../../../services/chefs-postes.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-chef-poste-admin',
  standalone: true,
  imports: [CommonModule, TableDynamic],
  templateUrl: './chef-poste-admin.html',
  styleUrl: './chef-poste-admin.css',
})
export class ChefPosteAdmin implements OnInit {

  loading = signal<boolean>(false);
  data = signal<ChefPoste[]>([]);
  toastMessage = signal<string | null>(null);
  toastType = signal<'success' | 'error'>('success');

  // Filtres
  filterPoste = signal<string>('');
  filterActif = signal<string>(''); // '', 'true', 'false'

  constructor(
    private readonly chefsPostes: ChefsPostesService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.refresh();
  }

  refresh() {
    this.loading.set(true);
    this.chefsPostes.listAll().subscribe({
      next: list => this.data.set(list),
      error: () => this.notify('Erreur de chargement', 'error'),
      complete: () => this.loading.set(false),
    });
  }

  // Handlers actions table
  onEdit(item: ChefPoste) {
    this.router.navigate(['/dashboard', 'chef-poste', 'edit', item.id]);
  }

  onRemove(item: ChefPoste) {
    if (!confirm('Voulez-vous désactiver ce chef de poste ? (archivage)')) return;
    this.chefsPostes.remove(item.id).subscribe({
      next: () => {
        this.notify('Chef de poste désactivé (archivé)', 'success');
        this.refresh();
      },
      error: (e) => this.notify(e.message || 'Désactivation impossible', 'error'),
    });
  }

  onResetPassword(item: ChefPoste) {
    if (!confirm(`Réinitialiser le mot de passe pour ${item.nom} ${item.prenom} ?\nUn nouveau mot de passe sera généré et envoyé par email.`)) return;
    this.chefsPostes.resetPassword(item.id).subscribe({
      next: () => {
        this.notify('Mot de passe réinitialisé. Un email a été envoyé.', 'success');
      },
      error: (e) => this.notify(e.message || 'Erreur lors de la réinitialisation', 'error'),
    });
  }

  onView(item: ChefPoste) {
    this.router.navigate(['/dashboard', 'chef-poste', 'view', item.id]);
  }

  // Ajout d'un nouveau chef de poste via le formulaire dynamique
  addQuick() {
    this.router.navigate(['/dashboard', 'chef-poste', 'edit', 'new']);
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
    a.download = 'chefs-postes.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  // Filtrage côté client
  get filteredData(): ChefPoste[] {
    const poste = this.filterPoste().toLowerCase().trim();
    const statut = this.filterActif();

    return this.data().filter(row => {
      const okPoste = !poste || (row.poste ?? '').toLowerCase().includes(poste);
      const okStatut = !statut || row.statutCompte === statut;
      return okPoste && okStatut;
    });
  }

  private notify(message: string, type: 'success' | 'error') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 2000);
  }
}
