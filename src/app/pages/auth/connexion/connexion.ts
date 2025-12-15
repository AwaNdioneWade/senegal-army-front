import { Component, Signal, computed, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-connexion',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './connexion.html',
  styleUrl: './connexion.css',
})
export class Connexion {

  form: FormGroup;
  submitting = signal(false);
  toastMessage = signal<string | null>(null);
  toastType = signal<'error' | 'success'>('error');
  showPassword = signal(false);

  private readonly matriculePattern = /^[A-Za-z]{3}\d{3}$|^[A-Za-z]{3}\d{4}$/; // ex: MIL001, ADM000
  private readonly passwordStrength =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{6,}$/;

  constructor(
    private readonly fb: FormBuilder,
    private readonly auth: AuthService,
    private readonly router: Router
  ) {
    this.form = this.fb.group({
      matricule: [
        localStorage.getItem('remember_matricule') ?? '',
        [Validators.required],
      ],
      password: ['', [Validators.required]],
      remember: [!!localStorage.getItem('remember_matricule')],
    });
  }

  get matriculeCtrl() { return this.form.get('matricule'); }
  get passwordCtrl() { return this.form.get('password'); }
  get rememberCtrl() { return this.form.get('remember'); }

  togglePasswordVisibility(): void {
    this.showPassword.update(value => !value);
  }

  submit(): void {
    // Vérifier seulement que les champs ne sont pas vides
    const matricule = this.form.get('matricule')?.value?.trim();
    const password = this.form.get('password')?.value?.trim();
    
    if (!matricule || !password) {
      this.showToast('Veuillez remplir tous les champs', 'error');
      return;
    }
    
    const remember = this.form.get('remember')?.value || false;
    this.submitting.set(true);
    this.auth.login(matricule, password, remember).subscribe({
      next: (user) => {
        this.showToast('Connexion réussie', 'success');
        this.router.navigateByUrl('/dashboard');
      },
      error: (err: Error) => {
        this.showToast(err.message || 'Matricule ou mot de passe incorrect', 'error');
        this.submitting.set(false);
      },
      complete: () => this.submitting.set(false),
    });
  }

  private showToast(message: string, type: 'error' | 'success') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 2500);
  }
}
