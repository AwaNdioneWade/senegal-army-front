import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-forget-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './forget-password.html',
  styleUrl: './forget-password.css',
})
export class ForgetPassword {
  form: FormGroup;
  submitting = signal(false);
  toastMessage = signal<string | null>(null);
  toastType = signal<'error' | 'success'>('error');
  emailSent = signal(false);
  private readonly apiUrl = environment.apiUrl;

  private readonly emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  private readonly matriculePattern = /^[A-Za-z]{3}\d{3}$|^[A-Za-z]{3}\d{4}$/;

  constructor(
    private readonly fb: FormBuilder,
    private readonly http: HttpClient,
    private readonly router: Router
  ) {
    this.form = this.fb.group({
      emailOrMatricule: [
        '',
        [Validators.required, Validators.pattern(new RegExp(`(${this.emailPattern.source})|(${this.matriculePattern.source})`))],
      ],
    });
  }

  get emailOrMatriculeCtrl() {
    return this.form.get('emailOrMatricule');
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.showToast('Veuillez entrer un email ou un matricule valide', 'error');
      return;
    }

    const emailOrMatricule = this.form.value.emailOrMatricule.trim();
    const isEmail = this.emailPattern.test(emailOrMatricule);
    
    // Si c'est un matricule, on doit le convertir en email
    const email = isEmail ? emailOrMatricule.toLowerCase() : `${emailOrMatricule.toLowerCase()}@armee.sn`;

    this.submitting.set(true);

    this.http
      .post<{ status: string; message?: string }>(`${this.apiUrl}/api/forgot-password`, {
        email: email,
      })
      .subscribe({
        next: (response) => {
          this.emailSent.set(true);
          this.showToast(
            'Un lien de réinitialisation a été envoyé à votre adresse email.',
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
            'Erreur lors de l\'envoi du lien de réinitialisation. Vérifiez votre email ou matricule.';
          this.showToast(errorMessage, 'error');
          this.submitting.set(false);
        },
        complete: () => {
          this.submitting.set(false);
        },
      });
  }

  private showToast(message: string, type: 'error' | 'success') {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => this.toastMessage.set(null), 5000);
  }
}
