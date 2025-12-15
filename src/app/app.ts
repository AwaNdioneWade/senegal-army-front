import { Component, OnDestroy } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd, ActivatedRoute } from '@angular/router';
import { Sidebar } from './shared/sidebar/sidebar';
import { Subscription } from 'rxjs';
import { NgIf } from '@angular/common';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Sidebar, NgIf],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected title = 'frontend';
  showSidebar = true;
  sidebarOpen = false; // Contrôle l'état du sidebar en mode mobile/tablet
  private sub?: Subscription;
  activeKey: string | null = null;

  // mapping keys -> route behavior can be extended
  private dashboardKeys = new Set([
    'militaires', 'chefs', 'postes', 'historique', 'notifications', 'parametres',
    'gardes-jour', 'pointage', 'notif-militaires', 'historique-local', 'mes-gardes', 'profil'
  ]);

  constructor(private router: Router, private route: ActivatedRoute) {
    // Routes d'authentification où le sidebar ne doit pas s'afficher
    const authRoutes = ['/', '/connexion', '/forget-password'];
    
    // set initial visibility
    this.showSidebar = !authRoutes.includes(this.router.url) && !this.router.url.startsWith('/password-reset/');
    // update on navigation end
    this.sub = this.router.events.subscribe((ev) => {
      if (ev instanceof NavigationEnd) {
        // Masquer le sidebar sur les routes d'authentification et de réinitialisation
        const isAuthRoute = authRoutes.includes(ev.urlAfterRedirects);
        const isPasswordResetRoute = ev.urlAfterRedirects.startsWith('/password-reset/');
        this.showSidebar = !isAuthRoute && !isPasswordResetRoute;
        // update activeKey from query params when on dashboard
        if (ev.urlAfterRedirects.startsWith('/dashboard')) {
          const qp = this.route.snapshot.queryParamMap.get('section');
          this.activeKey = qp || null;
        } else {
          this.activeKey = null;
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  handleNavigate(key: string) {
    // if it's a dashboard section, navigate to /dashboard with section qp
    if (this.dashboardKeys.has(key)) {
      this.router.navigate(['/dashboard'], { queryParams: { section: key } });
      this.activeKey = key;
      // Fermer le sidebar en mode mobile après navigation
      this.sidebarOpen = false;
      return;
    }

    // fallback: navigate to dashboard
    this.router.navigate(['/dashboard'], { queryParams: { section: key } });
    this.activeKey = key;
    // Fermer le sidebar en mode mobile après navigation
    this.sidebarOpen = false;
  }

  toggleSidebar() {
    this.sidebarOpen = !this.sidebarOpen;
  }

  closeSidebar() {
    this.sidebarOpen = false;
  }
}
