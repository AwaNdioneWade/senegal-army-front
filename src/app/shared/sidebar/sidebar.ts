import { Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService, AuthUser } from '../../services/auth.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar {

  @Input() activeKey: string | null = null;
  @Input() sidebarOpen: boolean = false;
  @Output() navigate = new EventEmitter<string>();

  get user() { return this.auth.currentUser; }

  constructor(private readonly auth: AuthService) {}

  items = computed(() => {
    const role = this.user()?.role;
    if (role === 'admin') {
      return [
        { key: 'militaires', label: 'Militaires' },
        { key: 'chefs', label: 'Chefs de poste' },
        { key: 'postes', label: 'Postes' },
        { key: 'historique', label: 'Historique des gardes' },
        { key: 'notifications', label: 'Notifications' },
        { key: 'rapports-militaires', label: 'Rapports militaires' },
      ];
    }
    if (role === 'chef-poste') {
      return [
        { key: 'gardes-jour', label: 'Mes gardes du jour' },
        { key: 'pointage', label: 'Pointage' },
        { key: 'notif-militaires', label: 'Notifications aux militaires' },
        { key: 'rapports-militaires', label: 'Rapports militaires' },
      ];
    }
    return [
      { key: 'mes-gardes', label: 'Mes gardes' },
      { key: 'mes-rapports', label: 'Mes rapports' },
      { key: 'notifications', label: 'Notifications' },
      { key: 'profil', label: 'Profil' },
    ];
  });

  onSelect(key: string) {
    this.navigate.emit(key);
  }
}
