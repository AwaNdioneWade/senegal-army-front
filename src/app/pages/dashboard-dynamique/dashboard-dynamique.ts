import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { MilitairesAdminComponent } from '../cruds/admin/militaires/militaires';
import { ChefPosteAdmin } from '../cruds/admin/chef-poste-admin/chef-poste-admin';
import { PostesAdmin } from '../cruds/admin/postes-admin/postes-admin';
import { HistoriqueAdminComponent } from '../cruds/admin/historiques-gardes-admin/historiques-gardes-admin';
import { NotificationsAdmin } from "../cruds/admin/notifications-admin/notifications-admin";
import { MesGardesMilitaire } from "../cruds/militaire/mes-gardes-militaire/mes-gardes-militaire";
import { MesRapportsMilitaire } from "../cruds/militaire/mes-rapports-militaire/mes-rapports-militaire";
import { NotificationsMilitaire } from "../cruds/militaire/notifications-militaire/notifications-militaire";
import { ProfilMilitaire } from "../cruds/militaire/profil-militaire/profil-militaire";
import { MesGardesDayChefPoste } from "../cruds/chef-poste/mes-gardes-day-chef-poste/mes-gardes-day-chef-poste";
import { Pointage } from '../cruds/chef-poste/pointage/pointage';
import { NotificationMilitaireChefPoste } from '../cruds/chef-poste/notification-militaire-chef-poste/notification-militaire-chef-poste';
import { HistoriqueLocalChefPoste } from '../cruds/chef-poste/historique-local-chef-poste/historique-local-chef-poste';
import { RapportsMilitaires as RapportsMilitairesChefPoste } from '../cruds/chef-poste/rapports-militaires/rapports-militaires';
import { RapportsMilitaires as RapportsMilitairesAdmin } from '../cruds/admin/rapports-militaires/rapports-militaires';

@Component({
  selector: 'app-dashboard-dynamique',
  standalone: true,
  imports: [CommonModule, MilitairesAdminComponent, ChefPosteAdmin,
    PostesAdmin, HistoriqueAdminComponent, NotificationsAdmin, MesGardesMilitaire,
    MesRapportsMilitaire, NotificationsMilitaire, ProfilMilitaire, MesGardesDayChefPoste, Pointage,
    NotificationMilitaireChefPoste, HistoriqueLocalChefPoste, RapportsMilitairesChefPoste, RapportsMilitairesAdmin
  ],
  templateUrl: './dashboard-dynamique.html',
  styleUrl: './dashboard-dynamique.css',
})
export class DashboardDynamique {

  activeKey = signal<string | null>(null);
  role: string | null = null;

  constructor(
    private readonly auth: AuthService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {
    // Section par défaut selon rôle
    this.role = this.auth.getRole();
    
    // Lire le query param 'section' pour définir la section active
    this.route.queryParams.subscribe(params => {
      const section = params['section'];
      if (section) {
        this.activeKey.set(section);
      } else {
        // Section par défaut selon rôle si aucun paramètre
        if (this.role === 'admin') this.activeKey.set('militaires');
        else if (this.role === 'chef-poste') this.activeKey.set('gardes-jour');
        else this.activeKey.set('mes-gardes');
      }
    });
  }

  handleNavigate(key: string) {
    this.activeKey.set(key);
    // Mettre à jour l'URL avec le query param
    this.router.navigate(['/dashboard'], { queryParams: { section: key } });
  }
}
