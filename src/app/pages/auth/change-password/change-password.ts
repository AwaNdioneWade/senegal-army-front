import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-change-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './change-password.html',
  styleUrl: './change-password.css',
})
export class ChangePassword implements OnInit {
  form: FormGroup;
  submitting = signal(false);
  toastMessage = signal<string | null>(null);
  toastType = signal<'error' | 'success'>('error');
  passwordReset = signal(false);
  token: string | null = null;
  email: string | null = null;
  showPassword = signal(false);
  showPasswordConfirmation = signal(false);
  private readonly apiUrl = environment.apiUrl;

  private readonly passwordStrength =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{6,}$/;

  constructor(
    private readonly fb: FormBuilder,
    private readonly http: HttpClient,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {
    this.form = this.fb.group(
      {
        password: [
          '',
          [
            Validators.required,
            Validators.pattern(this.passwordStrength),
            Validators.minLength(8),
          ],
        ],
        password_confirmation: ['', [Validators.required]],
      },
      {
        validators: this.passwordMatchValidator,
      }
    );
  }

  ngOnInit(): void {
    // Récupérer le token depuis les paramètres de route
    this.token = this.route.snapshot.paramMap.get('token');
    
    // Récupérer l'email depuis les query params
    this.email = this.route.snapshot.queryParamMap.get('email');

    // Vérifier que le token et l'email sont présents
    if (!this.token || !this.email) {
      this.showToast(
        'Lien de réinitialisation invalide. Veuillez demander un nouveau lien.',
        'error'
      );
      setTimeout(() => {
        this.router.navigate(['/forget-password']);
      }, 3000);
    }
  }

  get passwordCtrl() {
    return this.form.get('password');
  }

  get passwordConfirmationCtrl() {
    return this.form.get('password_confirmation');
  }

  passwordMatchValidator(form: FormGroup) {
    const password = form.get('password');
    const passwordConfirmation = form.get('password_confirmation');
    
    if (!password || !passwordConfirmation) {
      return null;
    }

    if (password.value !== passwordConfirmation.value) {
      passwordConfirmation.setErrors({ passwordMismatch: true });
      return { passwordMismatch: true };
    } else {
      passwordConfirmation.setErrors(null);
      return null;
    }
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.showToast('Veuillez corriger les erreurs du formulaire', 'error');
      return;
    }

    if (!this.token || !this.email) {
      this.showToast(
        'Lien de réinitialisation invalide. Veuillez demander un nouveau lien.',
        'error'
      );
      return;
    }

    this.submitting.set(true);

    this.http
      .post<{ status: string; message?: string }>(
        `${this.apiUrl}/api/reset-password`,
        {
          token: this.token,
          email: this.email,
          password: this.form.value.password,
          password_confirmation: this.form.value.password_confirmation,
        }
      )
      .subscribe({
        next: (response) => {
          this.passwordReset.set(true);
          this.showToast(
            'Votre mot de passe a été réinitialisé avec succès.',
            'success'
          );
          // Rediriger vers la connexion après 3 secondes
          setTimeout(() => {
            this.router.navigate(['/connexion']);
          }, 3000);
        },
        error: (err) => {
          const errorMessage =
            err?.error?.message ||
            err?.error?.errors?.email?.[0] ||
            'Erreur lors de la réinitialisation du mot de passe. Le lien peut être expiré ou invalide.';
          this.showToast(errorMessage, 'error');
          this.submitting.set(false);
        },
        complete: () => {
          this.submitting.set(false);
        },
      });
  }

  togglePasswordVisibility(): void {
    this.showPassword.update(value => !value);
  }

  togglePasswordConfirmationVisibility(): void {
    this.showPasswordConfirmation.update(value => !value);
  }

  private showToast(message: string, type: 'error' | 'success') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 5000);
  }
}
