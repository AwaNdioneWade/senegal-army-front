import { Component, EventEmitter, Input, Output, computed, signal, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-table-dynamic',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './table-dynamic.html',
  styleUrl: './table-dynamic.css',
})
export class TableDynamic {

  constructor(private cdr: ChangeDetectorRef) {}

  @Input() set data(value: any[]) {
    const newData = Array.isArray(value) ? value : [];
    const newLength = newData.length;
    const previousLength = this._previousDataLength;
    
    // Ne réinitialiser la page que si :
    // 1. C'est le premier chargement (previousLength === 0 et newLength > 0)
    // 2. La longueur a changé de manière significative (plus de 50% de différence)
    const significantChange = previousLength === 0 || 
      Math.abs(newLength - previousLength) > Math.max(previousLength * 0.5, 10);
    
    this._data.set(newData);
    this._previousDataLength = newLength;
    
    // Ne réinitialiser la page que si c'est vraiment nécessaire
    if (significantChange && previousLength === 0 && newLength > 0) {
      // Premier chargement
      this.currentPage.set(1);
    }
    // Sinon, garder la page actuelle pour permettre la pagination
  }
  @Input() set pageSize(value: number) {
    this._pageSize.set(value);
    this.currentPage.set(1);
  }
  get pageSize(): number {
    return this._pageSize();
  }
  @Input() visibleColumns: string[] | null = null;
  @Input() hideEdit = false;
  @Input() hideRemove = false;

  @Output() edit = new EventEmitter<any>();
  @Output() remove = new EventEmitter<any>();
  @Output() view = new EventEmitter<any>();

  private _data = signal<any[]>([]);
  private _previousDataLength = 0;
  private _pageSize = signal<number>(10);
  searchTerm = signal<string>('');
  currentPage = signal<number>(1);
  toastMessage = signal<string | null>(null);
  toastType = signal<'success' | 'error'>('success');
  showDeleteModal = signal<boolean>(false);
  itemToDelete = signal<any | null>(null);

  columns = computed<string[]>(() => {
    const list = this._data();
    if (!list || list.length === 0) return [];
    // Extraire les clés uniques en conservant l'ordre du premier objet
    const firstKeys = Object.keys(list[0] ?? {});
    const moreKeys = new Set<string>();
    for (const item of list) {
      Object.keys(item ?? {}).forEach(k => {
        if (!firstKeys.includes(k)) moreKeys.add(k);
      });
    }
    return [...firstKeys, ...Array.from(moreKeys)];
  });

  // Colonnes réellement affichées dans le tableau (les plus pertinentes)
  displayedColumns = computed<string[]>(() => {
    const all = this.columns();
    if (this.visibleColumns && this.visibleColumns.length) {
      return all.filter(c => this.visibleColumns!.includes(c));
    }
    // défaut : on affiche seulement les 5 premières colonnes jugées pertinentes
    return all.slice(0, 5);
  });

  filtered = computed<any[]>(() => {
    const term = this.searchTerm().toLowerCase().trim();
    const list = this._data();
    if (!term) return list;
    return list.filter(row =>
      this.columns().some(col => String(row?.[col] ?? '').toLowerCase().includes(term))
    );
  });

  paged = computed<any[]>(() => {
    const page = this.currentPage();
    const size = this._pageSize();
    const filtered = this.filtered();
    const start = (page - 1) * size;
    const result = filtered.slice(start, start + size);
    
    return result;
  });

  totalPages = computed<number>(() => {
    const size = Math.max(1, this._pageSize());
    const filteredLength = this.filtered().length;
    return Math.max(1, Math.ceil(filteredLength / size));
  });

  onSearch(value: string) {
    this.searchTerm.set(value);
    this.currentPage.set(1);
  }

  prevPage() {
    const current = this.currentPage();
    if (current > 1) {
      this.currentPage.set(current - 1);
    }
  }

  nextPage() {
    const current = this.currentPage();
    const total = this.totalPages();
    const filteredLength = this.filtered().length;
    const pageSize = this._pageSize();
    
    if (current < total) {
      const newPage = current + 1;
      this.currentPage.set(newPage);
      
      // Forcer la détection de changement
      this.cdr.detectChanges();
      
      // Vérifier après le changement
      setTimeout(() => {
      }, 0);
    } else {
      console.warn('Cannot go to next page: current >= total', { current, total });
    }
  }

  setPageSize(value: number) {
    this._pageSize.set(value);
    this.currentPage.set(1);
  }

  onEdit(item: any) {
    this.edit.emit(item);
    this.showToast('Modification (mock) effectuée', 'success');
  }

  onDelete(item: any) {
    this.itemToDelete.set(item);
    this.showDeleteModal.set(true);
  }

  confirmDelete() {
    const item = this.itemToDelete();
    if (item) {
    this.remove.emit(item);
      this.showToast('Suppression effectuée avec succès', 'success');
      this.closeDeleteModal();
    }
  }

  closeDeleteModal() {
    this.showDeleteModal.set(false);
    this.itemToDelete.set(null);
  }

  getItemLabel(item: any): string {
    if (!item) return 'Cet élément';
    
    // Essayer plusieurs champs possibles pour identifier l'élément
    const possibleFields = ['nom', 'prenom', 'matricule', 'libelle', 'titre', 'name', 'email', 'posteNom', 'militaireNom'];
    
    for (const field of possibleFields) {
      if (item[field]) {
        if (field === 'nom' && item['prenom']) {
          return `${item['prenom']} ${item['nom']}`;
        }
        return String(item[field]);
      }
    }
    
    // Si aucun champ trouvé, essayer d'afficher les premières valeurs
    const keys = Object.keys(item || {});
    if (keys.length > 0) {
      const firstValue = item[keys[0]];
      if (firstValue && typeof firstValue === 'string') {
        return firstValue;
      }
    }
    
    return 'Cet élément';
  }

  onView(item: any) {
    this.view.emit(item);
    this.showToast('Détails affichés (mock)', 'success');
  }

  private showToast(message: string, type: 'success' | 'error') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 2000);
  }
}
