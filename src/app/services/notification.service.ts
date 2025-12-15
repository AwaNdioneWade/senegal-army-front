import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface Notification {
  id: number;
  militaireId?: number | null;
  gardeId?: number | null;
  type: 'Rappel' | 'Changement' | 'Alerte' | 'Info';
  title: string;
  message: string;
  seen: boolean;
  readAt?: string | null;
  createdAt: string;
  garde?: {
    id: number;
    posteNom?: string | null;
    dateGarde?: string | null;
  } | null;
  recipientId?: number | null;
  recipientType?: 'militaire' | 'chef_poste' | 'admin' | null;
  senderId?: number | null;
  senderName?: string | null;
  decision?: 'confirmed' | 'rejected' | null;
  decisionAt?: string | null;
  decisionBy?: number | null;
  decisionComment?: string | null;
}

export interface NotificationResponse {
  data: Notification[];
  message: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  /**
   * Récupère toutes les notifications d'un militaire
   */
  getNotifications(militaireId: number, seen?: boolean): Observable<Notification[]> {
    let params = new HttpParams().set('militaireId', militaireId.toString());
    
    if (seen !== undefined) {
      params = params.set('seen', seen.toString());
    }

    return this.http.get<NotificationResponse>(`${this.apiUrl}/api/notifications`, { params }).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la récupération des notifications:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Récupère toutes les notifications d'un admin ou chef de poste
   */
  getAdminNotifications(recipientId: number, recipientType: 'admin' | 'chef_poste', seen?: boolean): Observable<Notification[]> {
    let params = new HttpParams()
      .set('recipientId', recipientId.toString())
      .set('recipientType', recipientType);
    
    if (seen !== undefined) {
      params = params.set('seen', seen.toString());
    }

    return this.http.get<NotificationResponse>(`${this.apiUrl}/api/notifications`, { params }).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la récupération des notifications admin:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Crée une nouvelle notification
   */
  createNotification(notification: {
    militaireId: number;
    gardeId?: number;
    type: 'Rappel' | 'Changement' | 'Alerte' | 'Info';
    title: string;
    message: string;
  }): Observable<Notification> {
    return this.http.post<{ data: Notification; message: string }>(
      `${this.apiUrl}/api/notifications`,
      notification
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la création de la notification:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Marque une notification comme vue
   */
  markAsSeen(notificationId: number): Observable<{ id: number; seen: boolean; readAt: string }> {
    return this.http.post<{ data: { id: number; seen: boolean; readAt: string }; message: string }>(
      `${this.apiUrl}/api/notifications/${notificationId}/seen`,
      {}
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la mise à jour de la notification:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Marque toutes les notifications d'un militaire comme vues
   */
  markAllAsSeen(militaireId: number): Observable<{ message: string; count: number }> {
    const params = new HttpParams().set('militaireId', militaireId.toString());
    
    return this.http.post<{ message: string; count: number }>(
      `${this.apiUrl}/api/notifications/mark-all-seen`,
      {},
      { params }
    ).pipe(
      catchError((error) => {
        console.error('Erreur lors de la mise à jour des notifications:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Supprime une notification
   */
  deleteNotification(notificationId: number): Observable<boolean> {
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/api/notifications/${notificationId}`
    ).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Erreur lors de la suppression de la notification:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Crée des notifications pour le chef de poste et l'admin lorsqu'un militaire envoie un message
   */
  notifyChefAndAdmin(data: {
    militaireId: number;
    type: 'presence' | 'retard' | 'demande' | 'autre';
    message: string;
    destination?: string;
  }): Observable<{ message: string; notifications: Array<{ type: string; id: number; name: string }> }> {
    return this.http.post<{ message: string; notifications: Array<{ type: string; id: number; name: string }> }>(
      `${this.apiUrl}/api/notifications/notify-chef-admin`,
      data
    ).pipe(
      catchError((error) => {
        console.error('Erreur lors de l\'envoi des notifications au chef et admin:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Confirme une notification (pour les admins et chefs de poste)
   */
  confirmerNotification(notificationId: number, commentaire?: string): Observable<{ id: number; decision: string; decisionAt: string }> {
    return this.http.post<{ data: { id: number; decision: string; decisionAt: string }; message: string }>(
      `${this.apiUrl}/api/notifications/${notificationId}/confirmer`,
      { commentaire: commentaire || '' }
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors de la confirmation de la notification:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Rejette une notification (pour les admins et chefs de poste)
   */
  rejeterNotification(notificationId: number, commentaire: string): Observable<{ id: number; decision: string; decisionAt: string }> {
    return this.http.post<{ data: { id: number; decision: string; decisionAt: string }; message: string }>(
      `${this.apiUrl}/api/notifications/${notificationId}/rejeter`,
      { commentaire }
    ).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Erreur lors du rejet de la notification:', error);
        return throwError(() => error);
      })
    );
  }
}

