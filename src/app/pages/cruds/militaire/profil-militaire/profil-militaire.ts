import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../services/auth.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';

interface MilitaryInfo {
  matricule: string;
  nom: string;
  prenom: string;
  grade: string;
  unite: string;
  fonction: string;
  statut: 'Actif' | 'Suspendu' | 'Affecté' | 'En Permission';
  dateIncorporation: string;
  posteHabituel?: string;
}

interface PersonalInfo {
  phone: string;
  email: string;
  address: string;
  photoUrl: string;
}

interface AccountInfo {
  username: string;
  lastLogin: string;
  lastLoginDevice: string;
}

interface ConnectionEntry {
  date: string;
  ip: string;
  device: 'Web' | 'Mobile';
}

interface PersonalForm {
  phone: string;
  email: string;
  address: string;
  photoUrl: string;
}

interface PasswordForm {
  current: string;
  next: string;
  confirm: string;
}

@Component({
  selector: 'app-profil-militaire',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profil-militaire.html',
  styleUrl: './profil-militaire.css',
})
export class ProfilMilitaire implements OnInit {
  private authService = inject(AuthService);
  private http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  militaryInfo: MilitaryInfo = {
    matricule: '',
    nom: '',
    prenom: '',
    grade: '',
    unite: '',
    fonction: '',
    statut: 'Actif',
    dateIncorporation: '',
    posteHabituel: '',
  };

  personalInfo: PersonalInfo = {
    phone: '',
    email: '',
    address: '',
    photoUrl: '/assets/images/militaire.jpg',
  };

  accountInfo: AccountInfo = {
    username: '',
    lastLogin: new Date().toISOString(),
    lastLoginDevice: 'Application Web',
  };

  connectionHistory: ConnectionEntry[] = [
    { date: this.shiftHours(-2), ip: '192.168.10.15', device: 'Web' },
    { date: this.shiftDays(-1), ip: '192.168.10.45', device: 'Mobile' },
    { date: this.shiftDays(-3), ip: '192.168.10.15', device: 'Web' },
    { date: this.shiftDays(-5), ip: '10.0.0.22', device: 'Web' },
    { date: this.shiftDays(-7), ip: '10.0.0.22', device: 'Mobile' },
  ];

  personalForm: PersonalForm = { ...this.personalInfo };
  passwordForm: PasswordForm = { current: '', next: '', confirm: '' };
  editingPersonal = false;
  personalFeedback: { type: 'success' | 'error'; text: string } | null = null;
  passwordFeedback: { type: 'success' | 'error'; text: string } | null = null;
  loading = false;

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile() {
    this.loading = true;
    const token = this.authService.getToken();
    
    if (!token) {
      this.loading = false;
      this.personalFeedback = { type: 'error', text: 'Vous devez être connecté pour voir votre profil' };
      return;
    }
    
    this.http.get<{ data: any; message: string }>(
      `${this.apiUrl}/api/militaires/profile/me`,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      }
    ).subscribe({
      next: (response) => {
        const data = response.data;
        
        // Mapper les données militaires
        if (data.militaryInfo) {
          this.militaryInfo = {
            matricule: data.militaryInfo.matricule || '',
            nom: data.militaryInfo.nom || '',
            prenom: data.militaryInfo.prenom || '',
            grade: data.militaryInfo.grade || '',
            unite: data.militaryInfo.unite || '',
            fonction: data.militaryInfo.fonction || '',
            statut: (data.militaryInfo.statut as any) || 'Actif',
            dateIncorporation: data.militaryInfo.dateIncorporation || '',
            posteHabituel: data.militaryInfo.posteHabituel || '',
          };
        }

        // Mapper les informations personnelles
        if (data.personalInfo) {
          this.personalInfo = {
            phone: data.personalInfo.phone || '',
            email: data.personalInfo.email || '',
            address: data.personalInfo.address || '',
            photoUrl: data.personalInfo.photoUrl || '/assets/images/militaire.jpg',
          };
          this.personalForm = { ...this.personalInfo };
        }

        // Mapper les informations de compte
        if (data.accountInfo) {
          this.accountInfo = {
            username: data.accountInfo.username || '',
            lastLogin: data.accountInfo.lastLogin || new Date().toISOString(),
            lastLoginDevice: data.accountInfo.lastLoginDevice || 'Application Web',
          };
        }

        this.loading = false;
      },
      error: (err) => {
        console.error('Erreur lors du chargement du profil:', err);
        this.loading = false;
        this.personalFeedback = { type: 'error', text: 'Erreur lors du chargement du profil' };
      }
    });
  }

  togglePersonalEdit() {
    if (this.editingPersonal) {
      this.personalForm = { ...this.personalInfo };
    }
    this.editingPersonal = !this.editingPersonal;
    this.personalFeedback = null;
  }

  savePersonalInfo() {
    if (!this.personalForm.phone.trim() || !this.personalForm.email.trim()) {
      this.personalFeedback = { type: 'error', text: 'Téléphone et email sont obligatoires.' };
      return;
    }
    if (!this.personalForm.email.includes('@')) {
      this.personalFeedback = { type: 'error', text: 'Adresse email invalide.' };
      return;
    }

    const token = this.authService.getToken();
    
    if (!token) {
      this.personalFeedback = { type: 'error', text: 'Vous devez être connecté pour modifier votre profil' };
      return;
    }
    
    this.http.put<{ data: any; message: string }>(
      `${this.apiUrl}/api/militaires/profile/me`,
      {
        phone: this.personalForm.phone.trim(),
        email: this.personalForm.email.trim(),
        address: this.personalForm.address.trim(),
        photoUrl: this.personalForm.photoUrl,
      },
      {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      }
    ).subscribe({
      next: (response) => {
        // Mettre à jour les informations personnelles avec la réponse
        if (response.data) {
          this.personalInfo = {
            phone: response.data.phone || this.personalForm.phone,
            email: response.data.email || this.personalForm.email,
            address: response.data.address || this.personalForm.address,
            photoUrl: response.data.photoUrl || this.personalForm.photoUrl,
          };
          this.personalForm = { ...this.personalInfo };
        }
        this.editingPersonal = false;
        this.personalFeedback = { type: 'success', text: 'Informations personnelles mises à jour avec succès.' };
        setTimeout(() => (this.personalFeedback = null), 3000);
      },
      error: (err) => {
        console.error('Erreur lors de la mise à jour:', err);
        const errorMessage = err?.error?.message || 'Erreur lors de la mise à jour des informations personnelles.';
        this.personalFeedback = { type: 'error', text: errorMessage };
        setTimeout(() => (this.personalFeedback = null), 5000);
      }
    });
  }

  uploadPhoto(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.personalForm.photoUrl = reader.result as string;
      if (!this.editingPersonal) {
        this.personalInfo.photoUrl = this.personalForm.photoUrl;
      }
    };
    reader.readAsDataURL(file);
  }

  changePassword() {
    const { current, next, confirm } = this.passwordForm;
    if (!current || !next || !confirm) {
      this.passwordFeedback = { type: 'error', text: 'Tous les champs sont obligatoires.' };
      return;
    }
    if (next.length < 8) {
      this.passwordFeedback = { type: 'error', text: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' };
      return;
    }
    if (next === current) {
      this.passwordFeedback = { type: 'error', text: 'Le nouveau mot de passe doit être différent de l\'ancien.' };
      return;
    }
    if (next !== confirm) {
      this.passwordFeedback = { type: 'error', text: 'La confirmation ne correspond pas.' };
      return;
    }

    const token = this.authService.getToken();
    
    if (!token) {
      this.passwordFeedback = { type: 'error', text: 'Vous devez être connecté pour changer votre mot de passe' };
      return;
    }
    
    this.http.post<{ message: string }>(
      `${this.apiUrl}/api/militaires/profile/change-password`,
      {
        currentPassword: current,
        newPassword: next,
        confirmPassword: confirm,
      },
      {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      }
    ).subscribe({
      next: (response) => {
        this.passwordFeedback = { type: 'success', text: response.message || 'Mot de passe mis à jour avec succès.' };
        this.passwordForm = { current: '', next: '', confirm: '' };
        setTimeout(() => (this.passwordFeedback = null), 3000);
      },
      error: (err) => {
        console.error('Erreur lors du changement de mot de passe:', err);
        const errorMessage = err?.error?.message || 'Erreur lors du changement de mot de passe.';
        this.passwordFeedback = { type: 'error', text: errorMessage };
        setTimeout(() => (this.passwordFeedback = null), 5000);
      }
    });
  }

  logout() {
    this.authService.logout().subscribe({
      next: () => {
        window.location.href = '/login';
      },
      error: (err) => {
        console.error('Erreur lors de la déconnexion:', err);
        // Forcer la déconnexion même en cas d'erreur
        window.location.href = '/login';
      }
    });
  }

  trackByConnection(_: number, entry: ConnectionEntry): string {
    return `${entry.date}-${entry.ip}`;
  }

  private shiftHours(delta: number): string {
    const date = new Date();
    date.setHours(date.getHours() + delta);
    return date.toISOString();
  }

  private shiftDays(delta: number): string {
    const date = new Date();
    date.setDate(date.getDate() + delta);
    return date.toISOString();
  }
}
