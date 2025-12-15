import { Routes } from '@angular/router';
import { Connexion } from './pages/auth/connexion/connexion';
import { ForgetPassword } from './pages/auth/forget-password/forget-password';
import { ChangePassword } from './pages/auth/change-password/change-password';
import { DashboardDynamique } from './pages/dashboard-dynamique/dashboard-dynamique';
import { FormDynamic } from './shared/form-dynamic/form-dynamic';
import { ModificationGarde } from './pages/cruds/chef-poste/mes-gardes-day-chef-poste/modification-garde/modification-garde';
import { Pointage } from './pages/cruds/chef-poste/pointage/pointage';
import { NotificationMilitaireChefPoste } from './pages/cruds/chef-poste/notification-militaire-chef-poste/notification-militaire-chef-poste';
import { RapportsMilitaires as RapportsMilitairesChefPoste } from './pages/cruds/chef-poste/rapports-militaires/rapports-militaires';
import { RapportsMilitaires as RapportsMilitairesAdmin } from './pages/cruds/admin/rapports-militaires/rapports-militaires';

export const routes: Routes = [
    {
        path: '',
        component: Connexion
    },
    { path: 'connexion', component: Connexion },
    { path: 'forget-password', component: ForgetPassword },
    { path: 'password-reset/:token', component: ChangePassword },
    { path: 'dashboard', component: DashboardDynamique },
    { path: 'dashboard/pointage', component: Pointage },
    { path: 'dashboard/notifications', component: NotificationMilitaireChefPoste },
    { path: 'dashboard/rapports-militaires', component: RapportsMilitairesChefPoste },
    { path: 'dashboard/admin/rapports-militaires', component: RapportsMilitairesAdmin },
    // Route générique avec slugs pour les formulaires dynamiques (ex: /dashboard/militaire/edit/1)
    { path: 'dashboard/:entity/:mode/:id', component: FormDynamic },
    { path: '**', redirectTo: '' }
];
