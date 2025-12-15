import { Component, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MilitaireService, Militaire, MILITAIRE_STATUTS } from '../../services/militaire.service';
import { ChefsPostesService, ChefPoste } from '../../services/chefs-postes.service';
import { PostesService, Poste, AffectationPosteWithDetails } from '../../services/postes.service';
import { GardeDayService } from '../../services/garde-day.service';
import { NotificationService } from '../../services/notification.service';
// Sidebar removed from imports because it's not used directly in this template
import { switchMap, forkJoin, of } from 'rxjs';

@Component({
  selector: 'app-form-dynamic',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './form-dynamic.html',
  styleUrl: './form-dynamic.css',
})
export class FormDynamic {

  title = 'Détails';
  mode: 'view' | 'edit' = 'view';
  entity = '';
  id: number | null = null;
  form: FormGroup | null = null;
  loading = false;
  statuts = MILITAIRE_STATUTS;
  grades = [
    'Soldat',
    'Caporal',
    'Caporal-chef',
    'Sergent',
    'Sergent-chef',
    'Adjudant',
    'Adjudant-chef',
    'Major',
    'Aspirant',
    'Sous-lieutenant',
    'Lieutenant',
    'Capitaine',
    'Commandant',
    'Lieutenant-colonel',
    'Colonel',
    'Général de brigade',
    'Général de division',
    'Général d\'armée'
  ];
  affectations: AffectationPosteWithDetails[] = [];
  loadingAffectations = false;
  listeChefsPostes: ChefPoste[] = [];
  chefPosteActuel: ChefPoste | null = null;
  listeMilitaires: Militaire[] = [];
  listePostes: Poste[] = []; // Liste des postes disponibles pour affectation
  showAffecterModal = false;
  
  // Modal de confirmation de suppression de garde
  showDeleteGardeModal = signal(false);
  gardeToDelete: { id: number; posteNom?: string; dateGarde: string; heureDebut: string; heureFin: string } | null = null;
  
  // Toast system
  toastMessage = signal<string | null>(null);
  toastType = signal<'success' | 'error' | 'warning'>('success');
  nouvelleAffectation = {
    militaireId: null as number | null,
    dateDebut: new Date().toISOString().split('T')[0],
    statutAffectation: 'en cours' as 'en cours' | 'terminée' | 'suspendue',
  };
  // Affectations à créer/modifier dans le formulaire
  affectationsTemp: Array<{
    militaireId: number | null;
    militaireNom?: string;
    dateDebut: string;
    statutAffectation: 'en cours' | 'terminée' | 'suspendue';
  }> = [];
  
  // Gardes à créer lors de la création d'un militaire
  gardesTemp: Array<{
    posteId: number | null;
    posteNom?: string;
    dateGarde: string;
    heureDebut: string;
    heureFin: string;
    fonctionJour?: string;
    heurePrevue?: string;
    statut: 'Prévu' | 'Présent' | 'En retard' | 'Absent' | 'Remplacé';
    commentaire?: string;
    notificationId?: number; // ID de la notification créée pour cette garde
  }> = [];
  
  // Gardes existantes d'un militaire (en mode édition/prévisualisation)
  gardesExistantes: Array<{
    id?: number;
    posteId: number | null;
    poste?: { id: number; nom: string; codePoste?: string };
    dateGarde: string;
    heureDebut: string;
    heureFin: string;
    fonctionJour?: string;
    heurePrevue?: string;
    statut: 'Prévu' | 'Présent' | 'En retard' | 'Absent' | 'Remplacé' | 'Fin de garde validée';
    commentaire?: string;
  }> = [];
  
  // Gardes supprimées (pour créer des notifications après enregistrement)
  gardesSupprimees: Array<{
    id: number;
    posteNom?: string;
    dateGarde: string;
    heureDebut: string;
    heureFin: string;
  }> = [];
  
  // Aperçu de la photo uploadée
  photoPreview: string | null = null;
  nouvelleAffectationTemp = {
    militaireId: null as number | null,
    dateDebut: new Date().toISOString().split('T')[0],
    statutAffectation: 'en cours' as 'en cours' | 'terminée' | 'suspendue',
  };
  
  nouvelleGardeTemp = {
    posteId: null as number | null,
    dateGarde: new Date().toISOString().split('T')[0],
    heureDebut: '',
    heureFin: '',
    fonctionJour: '',
    heurePrevue: '',
    statut: 'Prévu' as 'Prévu' | 'Présent' | 'En retard' | 'Absent' | 'Remplacé',
    commentaire: '',
  };

  // Vérifier si on peut ajouter une affectation
  get canAddAffectation(): boolean {
    try {
      const hasMilitaire = this.nouvelleAffectationTemp?.militaireId !== null && 
                           this.nouvelleAffectationTemp?.militaireId !== undefined;
      const hasDate = !!(this.nouvelleAffectationTemp?.dateDebut && 
                         typeof this.nouvelleAffectationTemp.dateDebut === 'string' &&
                         this.nouvelleAffectationTemp.dateDebut.trim() !== '');
      const militairesDisponibles = this.militairesDisponiblesForm || [];
      const hasMilitairesAvailable = militairesDisponibles.length > 0;
      return hasMilitaire && hasDate && hasMilitairesAvailable;
    } catch (error) {
      console.warn('Erreur dans canAddAffectation:', error);
      return false;
    }
  }
  
  // Vérifier si on peut ajouter une garde
  get canAddGarde(): boolean {
    try {
      const hasPoste = this.nouvelleGardeTemp?.posteId !== null && 
                       this.nouvelleGardeTemp?.posteId !== undefined;
      const hasDate = !!(this.nouvelleGardeTemp?.dateGarde && 
                         typeof this.nouvelleGardeTemp.dateGarde === 'string' &&
                         this.nouvelleGardeTemp.dateGarde.trim() !== '');
      const hasHeureDebut = !!(this.nouvelleGardeTemp?.heureDebut && 
                               typeof this.nouvelleGardeTemp.heureDebut === 'string' &&
                               this.nouvelleGardeTemp.heureDebut.trim() !== '');
      const hasHeureFin = !!(this.nouvelleGardeTemp?.heureFin && 
                             typeof this.nouvelleGardeTemp.heureFin === 'string' &&
                             this.nouvelleGardeTemp.heureFin.trim() !== '');
      
      // Vérifier que l'heure de fin est après l'heure de début
      if (hasHeureDebut && hasHeureFin) {
        const debut = this.nouvelleGardeTemp.heureDebut;
        const fin = this.nouvelleGardeTemp.heureFin;
        if (fin <= debut) {
          return false;
        }
      }
      
      // Vérifier que la date est dans le futur
      if (hasDate) {
        const dateGarde = new Date(this.nouvelleGardeTemp.dateGarde);
        const aujourdhui = new Date();
        aujourdhui.setHours(0, 0, 0, 0);
        if (dateGarde < aujourdhui) {
          return false;
        }
      }
      
      return hasPoste && hasDate && hasHeureDebut && hasHeureFin;
    } catch (error) {
      console.warn('Erreur dans canAddGarde:', error);
      return false;
    }
  }

  constructor(
    private readonly route: ActivatedRoute,
    private readonly fb: FormBuilder,
    private readonly militaires: MilitaireService,
    private readonly chefsPostes: ChefsPostesService,
    private readonly postes: PostesService,
    private readonly gardeService: GardeDayService,
    private readonly notificationService: NotificationService,
    private readonly router: Router,
  ) {
    this.route.paramMap.subscribe(params => {
      this.entity = params.get('entity') ?? '';
      const rawMode = (params.get('mode') as 'view' | 'edit') ?? 'view';
      const rawId = params.get('id');
      const isNew = rawId === 'new';

      this.mode = rawMode;
      if (isNew) {
        this.mode = 'edit';
        this.id = null;
      } else {
        this.id = rawId ? Number(rawId) : null;
      }
      this.title = this.mode === 'edit' ? 'Modifier' : 'Détails';
      this.initForEntity();
    });
  }

  private initForEntity() {
    if (this.entity === 'militaire') {
      // Charger la liste des postes disponibles
      this.postes.listAll().subscribe({
        next: list => {
          console.log('Postes récupérés depuis l\'API:', list);
          // Log pour voir la structure de chaque poste
          if (Array.isArray(list) && list.length > 0) {
            console.log('Structure du premier poste:', list[0]);
            console.log('Statut du premier poste:', list[0].statut, 'Type:', typeof list[0].statut);
          }
          // Filtrer seulement les postes actifs (gérer différents formats)
          // Afficher tous les postes sauf ceux explicitement marqués comme 'inactif'
          this.listePostes = Array.isArray(list) ? list.filter(p => {
            if (!p.statut) return true; // Si pas de statut, considérer comme actif
            const statut = String(p.statut).toLowerCase().trim();
            return statut !== 'inactif';
          }) : [];
          console.log('Postes actifs filtrés:', this.listePostes);
        },
        error: (err) => {
          console.error('Erreur lors du chargement des postes:', err);
          this.showToast('Erreur lors du chargement des postes', 'error');
          this.listePostes = [];
        },
      });

      // Charger la liste des chefs de poste disponibles
      this.chefsPostes.listAll().subscribe({
        next: list => {
          // Filtrer seulement les chefs actifs
          this.listeChefsPostes = list.filter(c => c.statutCompte === 'actif');
          console.log('Liste des chefs de poste chargée:', this.listeChefsPostes);
        },
      });

      // Edition d'un militaire existant
      if (this.id != null) {
        this.loading = true;
        this.militaires.getById(this.id).subscribe({
          next: (found) => {
            if (found) {
              // Log pour déboguer
              console.log('Données du militaire récupérées:', found);
              console.log('posteChef:', (found as any).posteChef);
              console.log('gardes:', (found as any).gardes);
              this.buildMilitaireForm(found, (found as any).posteChef);
              // Charger les gardes existantes du militaire depuis la réponse API
              if ((found as any).gardes && Array.isArray((found as any).gardes)) {
                this.gardesExistantes = (found as any).gardes.map((g: any) => ({
                  id: g.id,
                  posteId: g.posteId || null,
                  poste: g.poste || undefined,
                  dateGarde: g.dateGarde,
                  heureDebut: g.heureDebut,
                  heureFin: g.heureFin,
                  fonctionJour: g.fonctionJour,
                  heurePrevue: g.heurePrevue,
                  statut: g.statut,
                  commentaire: g.commentaire,
                }));
                console.log('Gardes existantes chargées depuis l\'API:', this.gardesExistantes);
              } else {
                // Fallback : charger depuis le service si pas dans la réponse
                this.loadGardesExistantes(this.id!);
              }
            } else {
              this.showToast('Militaire non trouvé', 'error');
            }
          },
          error: (err) => {
            const errorMessage = err?.message || 'Erreur lors du chargement du militaire';
            this.showToast(errorMessage, 'error');
            this.loading = false;
          },
          complete: () => (this.loading = false),
        });
      } else {
        // Création d'un nouveau militaire
        const empty: Militaire = {
          id: 0,
          matricule: '',
          nom: '',
          prenom: '',
          grade: '',
          posteAffectation: '',
          actif: true,
          statutCompte: 'actif',
          statut: '',
        };
        this.buildMilitaireForm(empty);
        // Initialiser la liste des gardes temporaires et existantes à vide
        this.gardesTemp = [];
        this.gardesExistantes = [];
      }
    } else if (this.entity === 'chef-poste') {
      // Charger la liste des postes disponibles
      this.postes.listAll().subscribe({
        next: list => {
          console.log('Postes récupérés depuis l\'API:', list);
          // Log pour voir la structure de chaque poste
          if (Array.isArray(list) && list.length > 0) {
            console.log('Structure du premier poste:', list[0]);
            console.log('Statut du premier poste:', list[0].statut, 'Type:', typeof list[0].statut);
          }
          // Filtrer seulement les postes actifs (gérer différents formats)
          this.listePostes = Array.isArray(list) ? list.filter(p => {
            const statut = p.statut?.toLowerCase?.() || p.statut;
            return statut === 'actif';
          }) : [];
          console.log('Postes actifs filtrés:', this.listePostes);
        },
        error: (err) => {
          console.error('Erreur lors du chargement des postes:', err);
          this.showToast('Erreur lors du chargement des postes', 'error');
          this.listePostes = [];
        },
      });

      // Edition d'un chef de poste existant
      if (this.id != null) {
        this.loading = true;
        this.chefsPostes.findById(this.id).subscribe({
          next: found => {
            if (found) this.buildChefPosteForm(found);
          },
          complete: () => (this.loading = false),
        });
      } else {
        // Création d'un nouveau chef de poste
        const empty: ChefPoste = {
          id: 0,
          matricule: '',
          nom: '',
          prenom: '',
          genre: 'H',
          poste: '',
          typePoste: 'monovalent',
          dateAffectation: new Date().toISOString().split('T')[0],
          statutCompte: 'actif',
        };
        this.buildChefPosteForm(empty);
      }
    } else if (this.entity === 'poste') {
      // Charger la liste des chefs de poste
      this.chefsPostes.listAll().subscribe({
        next: list => (this.listeChefsPostes = list),
      });
      // Charger la liste des militaires pour affectation
      this.militaires.listAll().subscribe({
        next: list => (this.listeMilitaires = list),
      });

      // Edition d'un poste existant
      if (this.id != null) {
        this.loading = true;
        this.postes.findById(this.id).subscribe({
          next: found => {
            if (found) {
              this.buildPosteForm(found);
              // Charger le chef de poste actuel
              if (found.chefPosteId) {
                this.chefsPostes.findById(found.chefPosteId).subscribe({
                  next: chef => (this.chefPosteActuel = chef || null),
                });
              }
              // Charger les affectations (view ou edit)
              if (this.id != null) {
                this.loadAffectations(this.id);
                // Charger aussi pour le formulaire en mode edit
                if (this.mode === 'edit') {
                  this.loadAffectationsForForm(this.id);
                }
              }
            }
          },
          complete: () => (this.loading = false),
        });
      } else {
        // Création d'un nouveau poste
        const empty: Poste = {
          id: 0,
          nom: '',
          type: 'polyvalent',
          statut: 'actif',
        };
        this.buildPosteForm(empty);
        // Initialiser la liste des affectations temporaires à vide
        this.affectationsTemp = [];
      }
    }
    else if (this.entity === 'garde') {
      // Charger la liste des militaires pour sélection
      this.militaires.listAll().subscribe({
        next: list => (this.listeMilitaires = list),
        error: (err) => {
          console.error('Erreur lors du chargement des militaires:', err);
          this.listeMilitaires = [];
        },
      });
      
      // Charger la liste des postes pour sélection
      this.postes.listAll().subscribe({
        next: list => {
          this.listePostes = list;
        },
        error: (err) => {
          console.error('Erreur lors du chargement des postes:', err);
          this.listePostes = [];
        },
      });
      
      const rawId = this.route.snapshot.paramMap.get('id');
      if (rawId && rawId !== 'new') {
        this.loading = true;
        this.gardeService.getGardeById(rawId).subscribe({
          next: found => {
            if (found) this.buildGardeForm(found);
          },
          error: (err) => {
            const errorMessage = err?.message || 'Erreur lors du chargement de la garde';
            this.showToast(errorMessage, 'error');
            this.loading = false;
          },
          complete: () => (this.loading = false),
        });
      } else {
        // création d'une nouvelle garde
        const empty: any = {
          id: null,
          militaireId: null,
          posteId: null,
          dateGarde: new Date().toISOString().split('T')[0],
          heureDebut: '',
          heureFin: '',
          fonctionJour: '',
          heurePrevue: '',
          heureArrivee: '',
          statut: 'Prévu',
          commentaire: '',
          remplacePar: null,
        };
        this.buildGardeForm(empty);
      }
      // Charger la liste des agents pour permettre la réaffectation
      this.gardeService.getAgents().subscribe(a => (this.agents = a));
      // Charger l'historique global (mock) — affichage côté garde
      this.gardeService.getTimeline().subscribe(t => (this.gardeHistory = t));
    }
  }

  private buildGardeForm(g: any) {
    // Si c'est une nouvelle garde, initialiser avec des valeurs par défaut
    const isNewGarde = this.id === null && this.mode === 'edit';
    
    this.form = this.fb.group({
      militaireId: [{ value: g.militaireId ?? null, disabled: this.mode === 'view' }, [Validators.required]],
      posteId: [{ value: g.posteId ?? null, disabled: this.mode === 'view' }, [Validators.required]],
      dateGarde: [{ value: g.dateGarde ?? new Date().toISOString().split('T')[0], disabled: this.mode === 'view' }, [Validators.required]],
      heureDebut: [{ value: g.heureDebut ?? g.heureGarde ?? '', disabled: this.mode === 'view' }, [Validators.required]],
      heureFin: [{ value: g.heureFin ?? '', disabled: this.mode === 'view' }, [Validators.required]],
      fonctionJour: [{ value: g.fonctionJour ?? '', disabled: this.mode === 'view' }],
      heurePrevue: [{ value: g.heurePrevue ?? '', disabled: this.mode === 'view' }],
      heureArrivee: [{ value: g.heureArrivee ?? '', disabled: this.mode === 'view' }],
      statut: [{ value: g.statut ?? 'Prévu', disabled: this.mode === 'view' }],
      commentaire: [{ value: g.commentaire ?? '', disabled: this.mode === 'view' }],
      remplacePar: [{ value: g.remplacePar ?? null, disabled: this.mode === 'view' }],
    });
    
    // Validation personnalisée : heureFin doit être après heureDebut
    if (this.form) {
      this.form.get('heureFin')?.setValidators([
        Validators.required,
        (control) => {
          const heureDebut = this.form?.get('heureDebut')?.value;
          if (heureDebut && control.value && control.value <= heureDebut) {
            return { heureFinInvalid: true };
          }
          return null;
        },
      ]);
    }
  }

  loadAffectations(posteId: number) {
    this.loadingAffectations = true;
    this.postes.listAffectationsByPoste(posteId).subscribe({
      next: list => (this.affectations = list),
      error: () => (this.affectations = []),
      complete: () => (this.loadingAffectations = false),
    });
  }

  loadAffectationsForForm(posteId: number) {
    // Pour la modification, on charge les affectations existantes pour référence
    // mais affectationsTemp est utilisé uniquement pour les NOUVELLES affectations à créer
    // Les affectations existantes sont déjà enregistrées et ne doivent pas être recréées
    this.affectationsTemp = [];
  }

  // Militaires disponibles pour affectation dans le formulaire
  get militairesDisponiblesForm(): Militaire[] {
    // S'assurer que listeMilitaires est toujours un tableau
    if (!this.listeMilitaires || !Array.isArray(this.listeMilitaires)) {
      return [];
    }
    
    // Exclure les militaires déjà dans affectationsTemp
    const militairesDejaDansTemp = this.affectationsTemp
      .map(a => a.militaireId)
      .filter((id): id is number => id !== null);
    
    // Si on est en mode modification, exclure aussi les militaires déjà affectés au poste
    if (this.id != null && this.affectations && this.affectations.length > 0) {
      const militairesDejaAffectes = this.affectationsActives
        .map(a => a.militaireId);
      return this.listeMilitaires.filter(
        m => m && m.id && 
             !militairesDejaDansTemp.includes(m.id) && 
             !militairesDejaAffectes.includes(m.id) && 
             m.actif !== false
      );
    }
    
    // Pour la création, exclure uniquement ceux dans affectationsTemp
    return this.listeMilitaires.filter(
      m => m && m.id && !militairesDejaDansTemp.includes(m.id) && m.actif !== false
    );
  }

  ajouterAffectationTemp() {
    // Validation
    if (!this.nouvelleAffectationTemp.militaireId) {
      this.showToast('Veuillez sélectionner un militaire', 'error');
      return;
    }

    if (!this.nouvelleAffectationTemp.dateDebut || this.nouvelleAffectationTemp.dateDebut.trim() === '') {
      this.showToast('Veuillez sélectionner une date de début', 'error');
      return;
    }

    const militaire = this.listeMilitaires.find(m => m.id === this.nouvelleAffectationTemp.militaireId);
    if (!militaire) {
      this.showToast('Militaire introuvable', 'error');
      return;
    }

    // Vérifier si ce militaire n'est pas déjà dans la liste temporaire
    const dejaDansTemp = this.affectationsTemp.some(a => a.militaireId === this.nouvelleAffectationTemp.militaireId);
    if (dejaDansTemp) {
      this.showToast('Ce militaire est déjà dans la liste des affectations à créer', 'warning');
      return;
    }

    // Vérifier le type de poste
    const posteType = this.form?.get('type')?.value;
    const hasChef = this.form?.get('chefPosteId')?.value;

    // Si monovalent sans chef et qu'on a déjà une affectation
    if (posteType === 'monovalent' && !hasChef && this.affectationsTemp.length >= 1) {
      this.showToast('Ce poste est monovalent sans chef. Vous ne pouvez affecter qu\'un seul militaire permanent.', 'warning');
      return;
    }

    // Ajouter à la liste temporaire
    this.affectationsTemp.push({
      militaireId: this.nouvelleAffectationTemp.militaireId,
      militaireNom: `${militaire.nom} ${militaire.prenom}`,
      dateDebut: this.nouvelleAffectationTemp.dateDebut,
      statutAffectation: this.nouvelleAffectationTemp.statutAffectation,
    });

    // Réinitialiser le formulaire
    this.nouvelleAffectationTemp = {
      militaireId: null,
      dateDebut: new Date().toISOString().split('T')[0],
      statutAffectation: 'en cours',
    };
    
    // Afficher un toast de succès
    this.showToast('Affectation ajoutée à la liste', 'success');
  }

  supprimerAffectationTemp(index: number) {
    this.affectationsTemp.splice(index, 1);
  }
  
  ajouterGardeTemp() {
    // Validation
    if (!this.nouvelleGardeTemp.posteId) {
      this.showToast('Veuillez sélectionner un poste', 'error');
      return;
    }

    if (!this.nouvelleGardeTemp.dateGarde || this.nouvelleGardeTemp.dateGarde.trim() === '') {
      this.showToast('Veuillez sélectionner une date de garde', 'error');
      return;
    }

    if (!this.nouvelleGardeTemp.heureDebut || this.nouvelleGardeTemp.heureDebut.trim() === '') {
      this.showToast('Veuillez sélectionner une heure de début', 'error');
      return;
    }

    if (!this.nouvelleGardeTemp.heureFin || this.nouvelleGardeTemp.heureFin.trim() === '') {
      this.showToast('Veuillez sélectionner une heure de fin', 'error');
      return;
    }

    // Vérifier que l'heure de fin est après l'heure de début
    if (this.nouvelleGardeTemp.heureFin <= this.nouvelleGardeTemp.heureDebut) {
      this.showToast('L\'heure de fin doit être après l\'heure de début', 'error');
      return;
    }

    // Vérifier que la date est dans le futur
    const dateGarde = new Date(this.nouvelleGardeTemp.dateGarde);
    const aujourdhui = new Date();
    aujourdhui.setHours(0, 0, 0, 0);
    if (dateGarde < aujourdhui) {
      this.showToast('La date de garde doit être dans le futur', 'error');
      return;
    }

    const poste = this.listePostes.find(p => p.id === this.nouvelleGardeTemp.posteId);
    if (!poste) {
      this.showToast('Poste introuvable', 'error');
      return;
    }

    // Vérifier les chevauchements avec les gardes déjà dans la liste
    const chevauchement = this.gardesTemp.some(g => {
      if (g.dateGarde !== this.nouvelleGardeTemp.dateGarde) {
        return false;
      }
      // Vérifier si les intervalles se chevauchent
      return (this.nouvelleGardeTemp.heureDebut < g.heureFin && this.nouvelleGardeTemp.heureFin > g.heureDebut);
    });

    if (chevauchement) {
      this.showToast('Cette garde chevauche avec une autre garde déjà ajoutée', 'error');
      return;
    }

    // Ajouter à la liste temporaire
    // Les notifications seront créées lors de l'enregistrement du formulaire (submit)
    this.gardesTemp.push({
      posteId: this.nouvelleGardeTemp.posteId,
      posteNom: poste.nom,
      dateGarde: this.nouvelleGardeTemp.dateGarde,
      heureDebut: this.nouvelleGardeTemp.heureDebut,
      heureFin: this.nouvelleGardeTemp.heureFin,
      fonctionJour: this.nouvelleGardeTemp.fonctionJour || undefined,
      heurePrevue: this.nouvelleGardeTemp.heurePrevue || undefined,
      statut: this.nouvelleGardeTemp.statut,
      commentaire: this.nouvelleGardeTemp.commentaire || undefined,
    });

    // Réinitialiser le formulaire
    this.nouvelleGardeTemp = {
      posteId: null,
      dateGarde: new Date().toISOString().split('T')[0],
      heureDebut: '',
      heureFin: '',
      fonctionJour: '',
      heurePrevue: '',
      statut: 'Prévu',
      commentaire: '',
    };
    
    // Afficher un toast de succès
    this.showToast('Garde ajoutée à la liste', 'success');
  }
  
  supprimerGardeTemp(index: number) {
    // Récupérer les informations de la garde avant de la supprimer
    const garde = this.gardesTemp[index];
    
    // Supprimer de la liste
    this.gardesTemp.splice(index, 1);
    
    // Les notifications seront créées lors de l'enregistrement du formulaire (submit)
    
    this.showToast('Garde retirée de la liste', 'success');
  }
  
  // Charger les gardes existantes d'un militaire
  loadGardesExistantes(militaireId: number) {
    this.gardeService.getGardes().subscribe({
      next: (gardes) => {
        // Filtrer les gardes pour ce militaire
        this.gardesExistantes = gardes
          .filter(g => g.militaireId === militaireId)
          .map(g => ({
            id: g.id,
            posteId: g.posteId || null,
            poste: g.poste || undefined,
            dateGarde: g.dateGarde,
            heureDebut: g.heureDebut,
            heureFin: g.heureFin,
            fonctionJour: g.fonctionJour,
            heurePrevue: g.heurePrevue,
            statut: g.statut,
            commentaire: g.commentaire,
          }));
        console.log('Gardes existantes chargées:', this.gardesExistantes);
      },
      error: (err) => {
        console.error('Erreur lors du chargement des gardes existantes:', err);
        this.gardesExistantes = [];
      },
    });
  }
  
  // Ouvrir le modal de confirmation de suppression de garde
  supprimerGardeExistante(gardeId: number) {
    // Récupérer les informations de la garde
    const garde = this.gardesExistantes.find(g => g.id === gardeId);
    
    if (garde) {
      // Stocker les informations de la garde à supprimer
      this.gardeToDelete = {
        id: gardeId,
        posteNom: garde.poste?.nom || 'non spécifié',
        dateGarde: garde.dateGarde,
        heureDebut: garde.heureDebut,
        heureFin: garde.heureFin,
      };
      
      // Ouvrir le modal
      this.showDeleteGardeModal.set(true);
    }
  }
  
  // Confirmer la suppression de la garde
  confirmDeleteGarde() {
    if (!this.gardeToDelete) {
      return;
    }
    
    const gardeId = this.gardeToDelete.id;
    
    // Vérifier si la garde n'est pas déjà marquée pour suppression
    const dejaMarquee = this.gardesSupprimees.some(g => g.id === gardeId);
    if (!dejaMarquee) {
      // Stocker les informations pour suppression et notification lors de l'enregistrement
      this.gardesSupprimees.push({
        id: gardeId,
        posteNom: this.gardeToDelete.posteNom,
        dateGarde: this.gardeToDelete.dateGarde,
        heureDebut: this.gardeToDelete.heureDebut,
        heureFin: this.gardeToDelete.heureFin,
      });
    }
    
    // Retirer visuellement de la liste locale (mais pas encore supprimée en base)
    const index = this.gardesExistantes.findIndex(g => g.id === gardeId);
    if (index !== -1) {
      this.gardesExistantes.splice(index, 1);
    }
    
    // Fermer le modal
    this.showDeleteGardeModal.set(false);
    this.gardeToDelete = null;
    
    this.showToast('Garde marquée pour suppression. Elle sera supprimée lors de l\'enregistrement.', 'success');
    }
  
  // Annuler la suppression de la garde
  cancelDeleteGarde() {
    this.showDeleteGardeModal.set(false);
    this.gardeToDelete = null;
  }
  
  // Formater une date pour l'affichage
  formatDate(dateString: string): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  }

  onMilitaireChange(value: number | null) {
    // Forcer la mise à jour
    this.nouvelleAffectationTemp.militaireId = value === null ? null : Number(value);
  }

  // Getter pour les affectations actives (pour le template)
  get affectationsActives(): AffectationPosteWithDetails[] {
    return this.affectations.filter(a => a.statutAffectation === 'en cours');
  }

  // Militaires disponibles pour affectation (non affectés à un poste actif)
  get militairesDisponibles(): Militaire[] {
    // S'assurer que listeMilitaires est toujours un tableau
    if (!this.listeMilitaires || !Array.isArray(this.listeMilitaires)) {
      return [];
    }
    
    const militairesActifsAffectes = (this.affectations || [])
      .filter(a => a.statutAffectation === 'en cours')
      .map(a => a.militaireId);
    return this.listeMilitaires.filter(
      m => m && m.id && !militairesActifsAffectes.includes(m.id) && m.actif !== false
    );
  }

  // Getters pour vérifier si les listes sont valides (pour le template)
  get isListePostesValid(): boolean {
    return Array.isArray(this.listePostes);
  }

  get isListeChefsPostesValid(): boolean {
    return Array.isArray(this.listeChefsPostes);
  }

  get isMilitairesDisponiblesFormValid(): boolean {
    return Array.isArray(this.militairesDisponiblesForm);
  }

  get isMilitairesDisponiblesValid(): boolean {
    return Array.isArray(this.militairesDisponibles);
  }

  // Agents disponibles pour réaffectation d'une garde
  agents: Array<any> = [];

  // Historique (timeline) chargé pour l'entité garde
  gardeHistory: Array<any> = [];

  // Agent sélectionné dans le formulaire de réaffectation
  selectedAgentId: string | null = null;

  ouvrirModalAffectation() {
    this.nouvelleAffectation = {
      militaireId: null,
      dateDebut: new Date().toISOString().split('T')[0],
      statutAffectation: 'en cours',
    };
    this.showAffecterModal = true;
  }

  fermerModalAffectation() {
    this.showAffecterModal = false;
    this.nouvelleAffectation = {
      militaireId: null,
      dateDebut: new Date().toISOString().split('T')[0],
      statutAffectation: 'en cours',
    };
  }

  affecterMilitaire() {
    if (!this.id || !this.nouvelleAffectation.militaireId) return;

    this.loadingAffectations = true;
    this.postes
      .createAffectation({
        posteId: this.id,
        militaireId: this.nouvelleAffectation.militaireId,
        dateDebut: this.nouvelleAffectation.dateDebut,
        statutAffectation: this.nouvelleAffectation.statutAffectation,
      })
            .subscribe({
              next: () => {
                this.loadAffectations(this.id!);
                this.fermerModalAffectation();
                this.showToast('Militaire affecté avec succès', 'success');
              },
              error: (err) => {
                this.showToast(err.message || 'Erreur lors de l\'affectation', 'error');
                this.loadingAffectations = false;
              },
            });
  }

  cloturerAffectation(affectationId: number) {
    // Utiliser confirm pour la confirmation, mais pas pour les messages d'erreur
    if (!confirm('Voulez-vous clôturer cette affectation ?')) return;

    if (!this.id) return;

    this.loadingAffectations = true;
    this.postes.terminerAffectation(affectationId, this.id).subscribe({
      next: () => {
        if (this.id) this.loadAffectations(this.id);
        this.showToast('Affectation clôturée avec succès', 'success');
      },
      error: (err) => {
        this.showToast(err.message || 'Erreur lors de la clôture', 'error');
        this.loadingAffectations = false;
      },
    });
  }

  private buildMilitaireForm(m: Militaire, posteChefData?: {
    id: number | null;
    estChefPoste: boolean;
    nom?: string;
    prenom?: string;
    poste: string;
    posteId: number | null;
    dateAffectation: string;
  } | null) {
    // Pour une nouvelle création, le matricule est désactivé car il sera généré automatiquement
    const isNewMilitaire = this.id === null && this.mode === 'edit';
    
    // Initialiser l'aperçu de la photo si c'est une URL (http/https) ou base64
    if (m.photo) {
      const photoStr = String(m.photo);
      if (photoStr.startsWith('data:image') || photoStr.startsWith('http://') || photoStr.startsWith('https://')) {
        this.photoPreview = photoStr;
      } else {
        this.photoPreview = null;
      }
    } else {
      this.photoPreview = null;
    }
    
    // Récupérer les valeurs de posteChef si disponibles
    const estChefPoste = posteChefData?.estChefPoste ?? false;
    const posteChef = posteChefData?.poste ?? '';
    const dateAffectationChef = posteChefData?.dateAffectation 
      ? posteChefData.dateAffectation 
      : (this.id != null ? new Date().toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
    
    // Déterminer le chefPosteId à utiliser (priorité à posteChef.id qui est un user_id)
    const chefPosteIdValue = posteChefData?.id ?? m.chefPosteId ?? null;
    
    // Log pour déboguer
    console.log('Construction du formulaire militaire avec posteChef:', {
      estChefPoste,
      posteChef,
      dateAffectationChef,
      posteChefData,
      chefPosteIdValue,
      mChefPosteId: m.chefPosteId,
    });
    
    this.form = this.fb.group({
      matricule: [{ value: m.matricule || '', disabled: this.mode === 'view' || isNewMilitaire }], // Non éditable pour nouvelle création
      nom: [{ value: m.nom, disabled: this.mode === 'view' }, [Validators.required]],
      prenom: [{ value: m.prenom, disabled: this.mode === 'view' }, [Validators.required]],
      grade: [{ value: m.grade ?? '', disabled: this.mode === 'view' }, [Validators.required]],
      photo: [{ value: m.photo ?? null, disabled: this.mode === 'view' }],
      unite: [{ value: m.unite ?? '', disabled: this.mode === 'view' }],
      dateNaissance: [{ value: m.dateNaissance ?? '', disabled: this.mode === 'view' }],
      posteAffectation: [{ value: m.posteAffectation ?? '', disabled: this.mode === 'view' }, [Validators.required]],
      chefPosteId: [{ value: chefPosteIdValue, disabled: this.mode === 'view' }],
      email: [{ value: m.email ?? '', disabled: this.mode === 'view' }],
      telephone: [{ value: m.telephone ?? '', disabled: this.mode === 'view' }, [this.telephoneSenegalaisValidator.bind(this)]],
      statutCompte: [{ value: m.statutCompte ?? (m.actif ? 'actif' : 'inactif'), disabled: this.mode === 'view' }, [Validators.required]],
      statut: [{ value: m.statut ?? '', disabled: this.mode === 'view' }],
      notes: [{ value: m.notes ?? '', disabled: this.mode === 'view' }],
      // Champs pour chef de poste - pré-remplis avec les données de posteChef
      estChefPoste: [{ value: estChefPoste, disabled: this.mode === 'view' }],
      posteChef: [{ value: posteChef, disabled: this.mode === 'view' }],
      dateAffectationChef: [{ value: dateAffectationChef, disabled: this.mode === 'view' }],
    });

    // Ajouter un listener pour gérer la validation conditionnelle du posteChef
    if (this.form) {
      // Appliquer la validation initiale si estChefPoste est true
      if (estChefPoste && posteChef) {
        const posteChefControl = this.form.get('posteChef');
        posteChefControl?.setValidators([Validators.required]);
        posteChefControl?.updateValueAndValidity();
      }
      
      // Listener pour les changements futurs
      this.form.get('estChefPoste')?.valueChanges.subscribe(estChef => {
        const posteChefControl = this.form?.get('posteChef');
        if (estChef) {
          posteChefControl?.setValidators([Validators.required]);
        } else {
          posteChefControl?.clearValidators();
          // Ne pas vider la valeur si on est en mode édition et que le militaire est déjà chef de poste
          // On vide seulement si l'utilisateur décoche manuellement la case
          if (!this.id || !estChefPoste) {
            posteChefControl?.setValue('');
          }
        }
        posteChefControl?.updateValueAndValidity();
      });
    }
  }

  private buildChefPosteForm(c: ChefPoste) {
    // Si le poste est déjà défini, récupérer son type depuis la liste des postes
    let typePosteFromPoste = c.typePoste ?? 'monovalent';
    if (c.poste && this.listePostes.length > 0) {
      const posteFound = this.listePostes.find(p => p.nom === c.poste);
      if (posteFound) {
        typePosteFromPoste = posteFound.type;
      }
    }

    this.form = this.fb.group({
      matricule: [{ value: c.matricule, disabled: this.mode === 'view' }, [Validators.required]],
      nom: [{ value: c.nom, disabled: this.mode === 'view' }, [Validators.required]],
      prenom: [{ value: c.prenom, disabled: this.mode === 'view' }, [Validators.required]],
      genre: [{ value: c.genre ?? 'H', disabled: this.mode === 'view' }],
      dateNaissance: [{ value: c.dateNaissance ?? '', disabled: this.mode === 'view' }],
      telephone: [{ value: c.telephone ?? '', disabled: this.mode === 'view' }, [Validators.required, this.telephoneSenegalaisValidator.bind(this)]],
      poste: [{ value: c.poste ?? '', disabled: this.mode === 'view' }, [Validators.required]],
      typePoste: [{ value: typePosteFromPoste, disabled: this.mode === 'view' }], // Auto-déterminé
      dateAffectation: [{ value: c.dateAffectation ?? new Date().toISOString().split('T')[0], disabled: this.mode === 'view' }],
      quartTravail: [{ value: c.quartTravail ?? '', disabled: this.mode === 'view' }],
      email: [{ value: c.email ?? '', disabled: this.mode === 'view' }],
      statutCompte: [{ value: c.statutCompte ?? 'actif', disabled: this.mode === 'view' }, [Validators.required]],
    });

    // Mettre à jour automatiquement le typePoste quand le poste change
    if (this.mode !== 'view') {
      this.form.get('poste')?.valueChanges.subscribe(nomPoste => {
        const posteSelected = this.listePostes.find(p => p.nom === nomPoste);
        if (posteSelected) {
          this.form?.patchValue({ typePoste: posteSelected.type }, { emitEvent: false });
        }
      });
    }
  }

  // Getter pour afficher le type de poste sélectionné (pour chef de poste)
  getTypePosteSelected(): string {
    const nomPoste = this.form?.get('poste')?.value;
    if (!nomPoste) return '';
    const poste = this.listePostes.find(p => p.nom === nomPoste);
    if (!poste) return '';
    return poste.type === 'monovalent' ? 'Monovalent (1 seul chef responsable)' : 'Polyvalent (plusieurs chefs adjoints possibles)';
  }

  // Getter pour afficher le type de poste sélectionné (pour militaire)
  getTypePosteForMilitaire(): string {
    const nomPoste = this.form?.get('posteAffectation')?.value;
    if (!nomPoste) return '';
    const poste = this.listePostes.find(p => p.nom === nomPoste);
    if (!poste) return '';
    return poste.type === 'monovalent' ? 'Monovalent (1 seul chef responsable)' : 'Polyvalent (plusieurs militaires possibles)';
  }

  private buildPosteForm(p: Poste) {
    this.form = this.fb.group({
      nom: [{ value: p.nom, disabled: this.mode === 'view' }, [Validators.required]],
      codePoste: [{ value: p.codePoste ?? '', disabled: true }], // Toujours en lecture seule, généré automatiquement
      description: [{ value: p.description ?? '', disabled: this.mode === 'view' }],
      type: [{ value: p.type, disabled: this.mode === 'view' }, [Validators.required]],
      statut: [{ value: p.statut, disabled: this.mode === 'view' }, [Validators.required]],
      chefPosteId: [{ value: p.chefPosteId ?? null, disabled: this.mode === 'view' }],
    });
  }

  get isEditMode(): boolean {
    return this.mode === 'edit';
  }

  get entityLabel(): string {
    if (this.entity === 'militaire') return 'Militaires';
    if (this.entity === 'chef-poste') return 'Chefs de poste';
    if (this.entity === 'poste') return 'Postes';
    return this.entity ? this.entity.charAt(0).toUpperCase() + this.entity.slice(1) : '';
  }

  get breadcrumb(): string[] {
    const last = this.isEditMode ? 'Modification' : 'Détails';
    return ['Dashboard', this.entityLabel, last];
  }

  // Calcul de l'activeKey pour le sidebar basé sur l'entity actuel
  get activeKey(): string | null {
    if (this.entity === 'militaire') return 'militaires';
    if (this.entity === 'chef-poste') return 'chefs';
    if (this.entity === 'poste') return 'postes';
    return null;
  }

  // Gestion de la navigation depuis le sidebar
  handleNavigate(key: string) {
    this.router.navigate(['/dashboard'], { queryParams: { section: key } });
  }

  goDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  // Méthode pour afficher un toast
  showToast(message: string, type: 'success' | 'error' | 'warning' = 'success'): void {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => {
      this.toastMessage.set(null);
    }, 3000); // Disparaît après 3 secondes
  }

  // Réinitialiser le mot de passe d'un chef de poste
  resetPasswordChefPoste() {
    if (!this.id) return;
    if (!confirm('Voulez-vous réinitialiser le mot de passe de ce chef de poste ?\nUn nouveau mot de passe sera généré et envoyé par email.')) return;
    
    this.chefsPostes.resetPassword(this.id).subscribe({
      next: () => {
        this.showToast('Mot de passe réinitialisé. Un email a été envoyé au chef de poste.', 'success');
      },
      error: (err) => {
        this.showToast(err.message || 'Erreur lors de la réinitialisation', 'error');
      },
    });
  }

  submit() {
    if (!this.form || this.mode !== 'edit') return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      // Afficher un toast pour informer l'utilisateur
      const errors = this.getValidationErrors();
      if (errors.length > 0) {
        this.showToast(`Veuillez corriger ${errors.length} erreur(s) avant d'enregistrer`, 'warning');
      }
      return;
    }

    this.loading = true;
    if (this.entity === 'militaire') {
      // Type étendu pour inclure les propriétés du formulaire (estChefPoste, posteChef, dateAffectationChef)
      // Utiliser getRawValue() pour récupérer TOUTES les valeurs, y compris celles des champs désactivés
      const payload = this.form.getRawValue() as Partial<Militaire> & {
        estChefPoste?: boolean;
        posteChef?: string;
        dateAffectationChef?: string;
      };
      if (this.id != null) {
        // Mise à jour
        // Récupérer les valeurs directement depuis les FormControls pour être sûr
        const estChefPosteControl = this.form.get('estChefPoste');
        const posteChefControl = this.form.get('posteChef');
        const dateAffectationChefControl = this.form.get('dateAffectationChef');
        
        // Gérer estChefPoste qui peut être boolean, string ou number selon le formulaire
        let estChefPoste: boolean = false;
        const estChefPosteValue = estChefPosteControl?.value ?? payload.estChefPoste;
        if (estChefPosteValue !== undefined && estChefPosteValue !== null) {
          if (typeof estChefPosteValue === 'boolean') {
            estChefPoste = estChefPosteValue;
          } else if (typeof estChefPosteValue === 'string') {
            estChefPoste = estChefPosteValue === 'true' || estChefPosteValue === '1' || estChefPosteValue.toLowerCase() === 'true';
          } else if (typeof estChefPosteValue === 'number') {
            estChefPoste = estChefPosteValue === 1;
          }
        }
        
        // Récupérer posteChef depuis le FormControl ou le payload
        const posteChefRaw = posteChefControl?.value ?? payload.posteChef;
        const posteChefTrimmed = posteChefRaw ? String(posteChefRaw).trim() : '';
        const posteChef = posteChefTrimmed === '' ? null : posteChefTrimmed;
        
        // Récupérer dateAffectationChef depuis le FormControl ou le payload
        const dateAffectationChefRaw = dateAffectationChefControl?.value ?? payload.dateAffectationChef;
        const dateAffectationChefTrimmed = dateAffectationChefRaw ? String(dateAffectationChefRaw).trim() : '';
        const dateAffectationChef = dateAffectationChefTrimmed === '' ? null : dateAffectationChefTrimmed;
        
        // Construire le payload de mise à jour avec tous les champs
        const updatePayload: any = { ...payload };
        
        // Ajouter les champs pour chef de poste
        updatePayload.estChefPoste = estChefPoste;
        updatePayload.posteChef = posteChef;
        updatePayload.dateAffectationChef = dateAffectationChef;
        
        // Ajouter les nouvelles gardes si fournies
        if (this.gardesTemp && this.gardesTemp.length > 0) {
          updatePayload.gardes = this.gardesTemp.map(g => ({
            posteId: g.posteId,
            dateGarde: g.dateGarde,
            heureDebut: g.heureDebut,
            heureFin: g.heureFin,
            fonctionJour: g.fonctionJour || null,
            heurePrevue: g.heurePrevue || null,
            statut: g.statut || 'Prévu',
            commentaire: g.commentaire || null,
          }));
          console.log('Nouvelles gardes à créer lors de la mise à jour:', updatePayload.gardes);
        }
        
        console.log('Données complètes à envoyer pour mise à jour:', {
          ...updatePayload,
          estChefPoste: updatePayload.estChefPoste,
          estChefPoste_type: typeof updatePayload.estChefPoste,
          posteChef: updatePayload.posteChef,
          dateAffectationChef: updatePayload.dateAffectationChef,
          nombre_gardes: updatePayload.gardes ? updatePayload.gardes.length : 0,
        });
        
        this.militaires.update(this.id, updatePayload).subscribe({
          next: (response: any) => {
            this.loading = false;
            let message = response?.message || 'Militaire mis à jour avec succès';
            
            // Vérifier si le chef de poste a été créé/mis à jour
            const posteChefResponse = response?.posteChef;
            if (posteChefResponse && posteChefResponse.estChefPoste && posteChefResponse.poste) {
              message += ` Le compte chef de poste a également été créé/mis à jour pour le poste "${posteChefResponse.poste}".`;
            }
            
            // Supprimer les gardes marquées pour suppression APRÈS l'enregistrement réussi
            const militaireId = this.id;
            if (militaireId && this.gardesSupprimees && this.gardesSupprimees.length > 0) {
              // Sauvegarder les informations des gardes supprimées pour les notifications
              const gardesSupprimeesInfo = [...this.gardesSupprimees];
              
              // Supprimer toutes les gardes en parallèle
              const deleteObservables = this.gardesSupprimees.map(garde => 
                this.gardeService.deleteGarde(garde.id)
              );
              
              forkJoin(deleteObservables).subscribe({
                next: () => {
                  console.log(`${this.gardesSupprimees.length} garde(s) supprimée(s) avec succès`);
                  
                  // Créer les notifications pour les gardes supprimées
                  gardesSupprimeesInfo.forEach((garde) => {
                    const dateGardeFormatted = new Date(garde.dateGarde).toLocaleDateString('fr-FR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric'
                    });
                    const heureDebutFormatted = garde.heureDebut.substring(0, 5);
                    const heureFinFormatted = garde.heureFin.substring(0, 5);
                    
                    this.notificationService.createNotification({
                      militaireId: militaireId,
                      type: 'Changement',
                      title: 'Garde supprimée',
                      message: `La garde au poste ${garde.posteNom} prévue pour le ${dateGardeFormatted} de ${heureDebutFormatted} à ${heureFinFormatted} a été supprimée de votre planning.`,
                    }).subscribe({
                      next: () => {
                        console.log('Notification créée pour la garde supprimée');
                      },
                      error: (err) => {
                        console.error('Erreur lors de la création de la notification:', err);
                      }
                    });
                  });
                  
                  // Réinitialiser la liste des gardes supprimées
                  this.gardesSupprimees = [];
                },
                error: (err) => {
                  console.error('Erreur lors de la suppression des gardes:', err);
                  // Ne pas bloquer le processus si la suppression échoue
                }
              });
            }
            
            // Créer les notifications pour les gardes ajoutées
            if (militaireId) {
              // Notifications pour les gardes ajoutées
              if (this.gardesTemp && this.gardesTemp.length > 0) {
                this.gardesTemp.forEach((garde) => {
                  const dateGardeFormatted = new Date(garde.dateGarde).toLocaleDateString('fr-FR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                  });
                  const heureDebutFormatted = garde.heureDebut.substring(0, 5);
                  const heureFinFormatted = garde.heureFin.substring(0, 5);
                  
                  this.notificationService.createNotification({
                    militaireId: militaireId,
                    type: 'Rappel',
                    title: 'Nouvelle garde ajoutée à votre planning',
                    message: `Une nouvelle garde au poste ${garde.posteNom || 'non spécifié'} a été ajoutée à votre planning pour le ${dateGardeFormatted} de ${heureDebutFormatted} à ${heureFinFormatted}.`,
                  }).subscribe({
                    next: () => {
                      console.log('Notification créée pour la garde ajoutée');
                    },
                    error: (err) => {
                      console.error('Erreur lors de la création de la notification:', err);
                    }
                  });
                });
                
                // Réinitialiser la liste des gardes temporaires après création des notifications
                this.gardesTemp = [];
              }
            }
            
            // Vérifier si des gardes ont été créées
            const gardesResponse = response?.gardes;
            if (gardesResponse && Array.isArray(gardesResponse) && gardesResponse.length > 0) {
              message += ` ${gardesResponse.length} nouvelle(s) garde(s) créée(s).`;
            } else if (this.gardesTemp && this.gardesTemp.length > 0) {
              message += ` ${this.gardesTemp.length} nouvelle(s) garde(s) créée(s).`;
            }
            
            this.showToast(message, 'success');
            setTimeout(() => {
              this.router.navigate(['/dashboard']);
            }, 1500);
          },
          error: (err) => {
            this.loading = false;
            const errorMessage = err?.error?.message || err?.message || 'Erreur lors de la mise à jour du militaire';
            this.showToast(errorMessage, 'error');
          },
        });
      } else {
        // Création - envoyer toutes les données au backend
        // Envoyer tous les champs même s'ils sont null (mais pas undefined)
        const createData: any = {
          nom: payload.nom || '',
          prenom: payload.prenom || '',
          grade: payload.grade !== undefined ? payload.grade : null,
          posteAffectation: payload.posteAffectation !== undefined ? payload.posteAffectation : null,
          statutCompte: payload.statutCompte || 'actif',
        };
        
        // Ajouter tous les champs optionnels s'ils sont définis (y compris null)
        if (payload.matricule !== undefined) {
          createData.matricule = payload.matricule;
        }
        if (payload.email !== undefined) {
          createData.email = payload.email;
        }
        if (payload.telephone !== undefined) {
          createData.telephone = payload.telephone;
        }
        if (payload.statut !== undefined) {
          createData.statut = payload.statut;
        }
        if (payload.unite !== undefined) {
          createData.unite = payload.unite;
        }
        if (payload.dateNaissance !== undefined) {
          createData.dateNaissance = payload.dateNaissance;
        }
        if (payload.photo !== undefined) {
          createData.photo = payload.photo;
        }
        if (payload.notes !== undefined) {
          createData.notes = payload.notes;
        }
        // Gérer chefPosteId : toujours l'envoyer, même si null
        let chefPosteIdValue: number | null = null;
        const chefPosteIdRaw = payload.chefPosteId;
        
        if (chefPosteIdRaw !== undefined && chefPosteIdRaw !== null) {
          // Convertir en nombre selon le type
          if (typeof chefPosteIdRaw === 'string') {
            const trimmedStr = String(chefPosteIdRaw).trim();
            if (trimmedStr === '' || trimmedStr === 'null' || trimmedStr === 'undefined') {
              chefPosteIdValue = null;
            } else {
              const num = Number(trimmedStr);
              chefPosteIdValue = isNaN(num) || num <= 0 ? null : num;
            }
          } else if (typeof chefPosteIdRaw === 'number' && chefPosteIdRaw > 0) {
            chefPosteIdValue = chefPosteIdRaw;
          }
        }
        
        // Toujours envoyer chefPosteId, même si null
        createData.chefPosteId = chefPosteIdValue;
        
        // Vérifier si on doit créer aussi un chef de poste
        // Récupérer les valeurs directement depuis les FormControls pour être sûr
        const estChefPosteControl = this.form.get('estChefPoste');
        const posteChefControl = this.form.get('posteChef');
        const dateAffectationChefControl = this.form.get('dateAffectationChef');
        
        // Gérer estChefPoste qui peut être boolean, string ou number selon le formulaire
        // IMPORTANT: S'assurer que c'est toujours un booléen pur (true/false), pas une chaîne
        let estChefPoste: boolean = false;
        const estChefPosteValue = estChefPosteControl?.value ?? payload.estChefPoste;
        if (estChefPosteValue !== undefined && estChefPosteValue !== null) {
          if (typeof estChefPosteValue === 'boolean') {
            estChefPoste = estChefPosteValue;
          } else if (typeof estChefPosteValue === 'string') {
            estChefPoste = estChefPosteValue === 'true' || estChefPosteValue === '1' || estChefPosteValue.toLowerCase() === 'true';
          } else if (typeof estChefPosteValue === 'number') {
            estChefPoste = estChefPosteValue === 1;
          }
        }
        
        // Récupérer posteChef depuis le FormControl ou le payload
        // Convertir en string et trim pour éviter les espaces
        const posteChefRaw = posteChefControl?.value ?? payload.posteChef;
        const posteChefTrimmed = posteChefRaw ? String(posteChefRaw).trim() : '';
        // Envoyer null si vide, sinon la valeur trimée
        const posteChef = posteChefTrimmed === '' ? null : posteChefTrimmed;
        
        // Récupérer dateAffectationChef depuis le FormControl ou le payload
        const dateAffectationChefRaw = dateAffectationChefControl?.value ?? payload.dateAffectationChef;
        const dateAffectationChefTrimmed = dateAffectationChefRaw ? String(dateAffectationChefRaw).trim() : '';
        // Si vide, utiliser la date du jour par défaut (format YYYY-MM-DD)
        const dateAffectationChef = dateAffectationChefTrimmed === '' ? new Date().toISOString().split('T')[0] : dateAffectationChefTrimmed;
        
        // Log pour déboguer
        console.log('Données chef de poste à envoyer:', {
          estChefPoste,
          estChefPoste_type: typeof estChefPoste,
          posteChef,
          posteChef_type: typeof posteChef,
          dateAffectationChef,
        });
        
        // Toujours envoyer les champs pour la création d'un chef de poste
        // IMPORTANT: estChefPoste doit être un booléen pur (true/false), pas une chaîne
        createData.estChefPoste = estChefPoste; // booléen pur
        createData.posteChef = posteChef; // string ou null (pas de chaîne vide)
        createData.dateAffectationChef = dateAffectationChef; // string (date au format YYYY-MM-DD)
        
        // Ajouter la liste de gardes si fournie (optionnel)
        if (this.gardesTemp && this.gardesTemp.length > 0) {
          createData.gardes = this.gardesTemp.map(g => ({
            posteId: g.posteId,
            dateGarde: g.dateGarde,
            heureDebut: g.heureDebut,
            heureFin: g.heureFin,
            fonctionJour: g.fonctionJour || null,
            heurePrevue: g.heurePrevue || null,
            statut: g.statut || 'Prévu',
            commentaire: g.commentaire || null,
          }));
          console.log('Gardes à envoyer au backend:', createData.gardes);
          console.log('Nombre de gardes:', createData.gardes.length);
        } else {
          console.log('Aucune garde à envoyer (gardesTemp vide ou null)');
        }
        
        console.log('Données complètes à envoyer:', createData);
        
        this.militaires
          .create(createData as Omit<Militaire, 'id'> & {
            estChefPoste?: boolean;
            posteChef?: string;
            dateAffectationChef?: string;
          })
          .subscribe({
            next: (response) => {
              const matriculeGenere = response?.matricule || (response as any)?.user?.matricule;
              const userId = (response as any)?.user?.id || (response as any)?.id;
              
              // Log de la réponse complète pour déboguer
              console.log('Réponse complète du backend:', response);
              
              // Mettre à jour le champ matricule avec la valeur générée
              if (matriculeGenere && this.form) {
                const matriculeControl = this.form.get('matricule');
                if (matriculeControl) {
                  matriculeControl.enable({ emitEvent: false });
                  matriculeControl.setValue(matriculeGenere, { emitEvent: false });
                  matriculeControl.disable({ emitEvent: false });
                }
              }
              
              this.loading = false;
              // Le backend a déjà créé le chef de poste et la garde si nécessaire
              // Construire le message de succès
              let message = `✅ Militaire enregistré avec succès ! Matricule: ${matriculeGenere || 'généré'}. Les identifiants ont été envoyés par email.`;
              
              // Vérifier si le chef de poste a été créé (via la réponse posteChef)
              // La réponse peut contenir posteChef avec les informations du chef de poste créé
              const posteChefResponse = (response as any)?.posteChef;
              if (posteChefResponse && posteChefResponse.estChefPoste && posteChefResponse.poste) {
                message += ` Le compte chef de poste a également été créé pour le poste "${posteChefResponse.poste}".`;
                console.log('Chef de poste créé:', posteChefResponse);
              } else if (estChefPoste && posteChef) {
                // Fallback: utiliser les valeurs envoyées si la réponse ne contient pas posteChef
                message += ` Le compte chef de poste a également été créé pour le poste "${posteChef}".`;
              }
              
              // Vérifier si des gardes ont été créées
              const gardesResponse = (response as any)?.gardes;
              if (gardesResponse && Array.isArray(gardesResponse) && gardesResponse.length > 0) {
                message += ` ${gardesResponse.length} garde(s) créée(s) avec notifications automatiques.`;
                
                // Les notifications sont déjà créées automatiquement par le backend lors de la création
                // (notification de bienvenue + notifications pour chaque garde)
                if (userId) {
                  console.log(`Notifications créées automatiquement par le backend pour le nouveau militaire et ${gardesResponse.length} garde(s)`);
                }
              } else {
                // Même sans gardes, une notification de bienvenue a été créée par le backend
                if (userId) {
                  console.log('Notification de bienvenue créée automatiquement par le backend');
                }
              }
              
              // Le message du backend indique déjà si la garde a été créée
              const backendMessage = (response as any)?.message;
              if (backendMessage && backendMessage.includes('garde')) {
                // Le backend a déjà inclus l'information sur la garde dans le message
                message = backendMessage;
              }
              
              this.showToast(message, 'success');
              setTimeout(() => {
                this.router.navigate(['/dashboard']);
              }, 3000);
            },
            error: (err) => {
              this.loading = false;
              const errorMessage = err?.error?.message || err?.message || 'Erreur lors de la création du compte militaire';
              this.showToast(errorMessage, 'error');
            },
          });
      }
    } else if (this.entity === 'chef-poste') {
      const payload = this.form.getRawValue() as Partial<ChefPoste>;
      if (this.id != null) {
        // Mise à jour
        this.chefsPostes.update(this.id, payload).subscribe({
          next: () => {
            this.loading = false;
            this.showToast('Chef de poste mis à jour avec succès', 'success');
            setTimeout(() => {
              this.router.navigate(['/dashboard']);
            }, 1500);
          },
          error: () => {
            this.loading = false;
            this.showToast('Erreur lors de la mise à jour du chef de poste', 'error');
          },
        });
      } else {
        // Création
        const { matricule, nom, prenom, genre, dateNaissance, telephone, poste, typePoste, dateAffectation, quartTravail, email, statutCompte } = payload;
        this.chefsPostes
          .create({
            matricule: matricule ?? '',
            nom: nom ?? '',
            prenom: prenom ?? '',
            genre: genre as 'H' | 'F' | undefined,
            dateNaissance,
            telephone,
            poste,
            typePoste: typePoste as 'monovalent' | 'polyvalent' | undefined,
            dateAffectation,
            quartTravail,
            email,
            statutCompte: (statutCompte as 'actif' | 'désactivé' | 'en attente') || 'actif',
          })
          .subscribe({
            next: () => {
              this.loading = false;
              this.showToast('Chef de poste créé avec succès', 'success');
              setTimeout(() => {
                this.router.navigate(['/dashboard']);
              }, 1500);
            },
            error: () => {
              this.loading = false;
              this.showToast('Erreur lors de la création du chef de poste', 'error');
            },
          });
      }
    } else if (this.entity === 'poste') {
      const payload = this.form.getRawValue() as Partial<Poste>;
      if (this.id != null) {
        // Mise à jour
        this.postes.update(this.id, payload).pipe(
          switchMap((posteUpdated) => {
            // Créer les affectations après mise à jour du poste
            if (this.affectationsTemp.length > 0) {
              const affectationsToCreate = this.affectationsTemp
                .filter(a => a.militaireId !== null)
                .map(a => 
                  this.postes.createAffectation({
                    posteId: this.id!,
                    militaireId: a.militaireId!,
                    dateDebut: a.dateDebut,
                    statutAffectation: a.statutAffectation,
                  })
                );
              
              if (affectationsToCreate.length > 0) {
                return forkJoin(affectationsToCreate).pipe(
                  switchMap(() => of(posteUpdated))
                );
              }
            }
            return of(posteUpdated);
          })
        ).subscribe({
                 next: () => {
                   this.loading = false;
                   this.showToast('Poste mis à jour avec succès', 'success');
                   setTimeout(() => {
                     this.router.navigate(['/dashboard'], { queryParams: { section: 'postes' } });
                   }, 1500);
                 },
                 error: (err) => {
                   this.showToast(err.message || 'Erreur lors de la sauvegarde', 'error');
                   this.loading = false;
                 },
        });
      } else {
        // Création
        const { nom, codePoste, description, type, statut, chefPosteId } = payload;
        
        // Préparer les affectations à envoyer avec le poste
        const affectations = this.affectationsTemp
          .filter(a => a.militaireId !== null)
          .map(a => ({
            militaireId: a.militaireId!,
            dateDebut: a.dateDebut,
            statutAffectation: a.statutAffectation || 'en cours',
          }));
        
        // Ne pas envoyer codePoste s'il est vide, le backend le générera automatiquement
        const createPayload: any = {
          nom: nom ?? '',
          description,
          type: (type as 'monovalent' | 'polyvalent') || 'polyvalent',
          statut: (statut as 'actif' | 'inactif') || 'actif',
          chefPosteId: chefPosteId ? Number(chefPosteId) : undefined,
          affectations: affectations.length > 0 ? affectations : undefined,
        };
        
        // Inclure codePoste uniquement s'il existe déjà (en cas de modification après création)
        if (codePoste && codePoste.trim() !== '') {
          createPayload.codePoste = codePoste;
        }
        
        this.postes
          .create(createPayload)
                 .subscribe({
                   next: () => {
                     this.loading = false;
                     this.showToast('Poste créé avec succès', 'success');
                     setTimeout(() => {
                       this.router.navigate(['/dashboard'], { queryParams: { section: 'postes' } });
                     }, 1500);
                   },
                   error: (err) => {
                     this.showToast(err.message || 'Erreur lors de la création', 'error');
                     this.loading = false;
                   },
                 });
      }
    } else if (this.entity === 'garde') {
      const payload = this.form.getRawValue();
      const rawId = this.route.snapshot.paramMap.get('id');
      
      // Préparer les données pour l'API
      const gardeData: any = {
        militaireId: payload.militaireId,
        posteId: payload.posteId,
        dateGarde: payload.dateGarde,
        heureDebut: payload.heureDebut,
        heureFin: payload.heureFin,
        fonctionJour: payload.fonctionJour || null,
        heurePrevue: payload.heurePrevue || null,
        statut: payload.statut || 'Prévu',
        commentaire: payload.commentaire || null,
      };
      
      if (rawId && rawId !== 'new') {
        // Mise à jour d'une garde existante
        const gardeId = Number(rawId);
        if (isNaN(gardeId)) {
          this.loading = false;
          this.showToast('ID de garde invalide', 'error');
          return;
        }
        this.gardeService.updateGarde(gardeId, gardeData).subscribe({
          next: () => {
            this.loading = false;
            this.showToast('Garde mise à jour avec succès', 'success');
            setTimeout(() => {
              this.router.navigate(['/dashboard'], { queryParams: { section: 'gardes-jour' } });
            }, 1500);
          },
          error: (err) => {
            this.loading = false;
            const errorMessage = err?.error?.message || err?.message || 'Erreur lors de la mise à jour de la garde';
            this.showToast(errorMessage, 'error');
          },
        });
      } else {
        // Création d'une nouvelle garde
        this.gardeService.createGarde(gardeData).subscribe({
          next: () => {
            this.loading = false;
            this.showToast('Garde créée avec succès', 'success');
            setTimeout(() => {
              this.router.navigate(['/dashboard'], { queryParams: { section: 'gardes-jour' } });
            }, 1500);
          },
          error: (err) => {
            this.loading = false;
            const errorMessage = err?.error?.message || err?.message || 'Erreur lors de la création de la garde';
            this.showToast(errorMessage, 'error');
          },
        });
      }
    }
  }

  reaffecterGarde(agentIdParam?: string | null) {
    const agentId = agentIdParam ?? this.selectedAgentId;
    if (!agentId) {
      this.showToast('Sélectionnez un agent pour la réaffectation', 'error');
      return;
    }
    const rawId = this.route.snapshot.paramMap.get('id');
    if (!rawId) {
      this.showToast('Garde introuvable', 'error');
      return;
    }
    this.loading = true;
    this.gardeService.reaffecterGarde(rawId, agentId).subscribe({
      next: (updated) => {
        this.loading = false;
        if (updated) {
          this.buildGardeForm(updated);
        }
        // Reload timeline / history
        this.gardeService.getTimeline().subscribe(t => (this.gardeHistory = t));
        this.showToast('Réaffectation enregistrée', 'success');
      },
      error: () => {
        this.loading = false;
        this.showToast('Erreur lors de la réaffectation', 'error');
      }
    });
  }

  /**
   * Validateur personnalisé pour les numéros de téléphone sénégalais
   * Format accepté : 77XXXXXXX, 78XXXXXXX, 76XXXXXXX, 70XXXXXXX (9 chiffres)
   */
  telephoneSenegalaisValidator(control: AbstractControl): ValidationErrors | null {
    const value = control.value;
    
    // Si le champ est vide, on ne valide pas (car il est optionnel pour les militaires)
    if (!value || (typeof value === 'string' && value.trim() === '')) {
      return null;
    }

    // Convertir en string et nettoyer la valeur (enlever les espaces, tirets, etc.)
    const stringValue = String(value);
    const cleanedValue = stringValue.replace(/\s+/g, '').replace(/-/g, '');

    // Vérifier que c'est un nombre
    if (!/^\d+$/.test(cleanedValue)) {
      return { telephoneSenegalais: { message: 'Le numéro de téléphone doit contenir uniquement des chiffres' } };
    }

    // Vérifier la longueur (9 chiffres)
    if (cleanedValue.length !== 9) {
      return { telephoneSenegalais: { message: 'Le numéro de téléphone sénégalais doit contenir 9 chiffres' } };
    }

    // Vérifier que le numéro commence par 77, 78, 76 ou 70
    const validPrefixes = ['77', '78', '76', '70'];
    const prefix = cleanedValue.substring(0, 2);
    
    if (!validPrefixes.includes(prefix)) {
      return { telephoneSenegalais: { message: 'Le numéro de téléphone doit commencer par 77, 78, 76 ou 70' } };
    }

    return null;
  }

  /**
   * Empêche la saisie de lettres dans le champ téléphone
   */
  onTelephoneKeyPress(event: KeyboardEvent): boolean {
    const charCode = event.which ? event.which : event.keyCode;
    // Autoriser uniquement les chiffres (0-9)
    if (charCode > 31 && (charCode < 48 || charCode > 57)) {
      event.preventDefault();
      return false;
    }
    return true;
  }

  /**
   * Gère la sélection d'un fichier photo
   */
  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    
    if (!file) {
      return;
    }

    // Vérifier la taille du fichier (max 5MB)
    const maxSize = 5 * 1024 * 1024; // 5MB en bytes
    if (file.size > maxSize) {
      this.showToast('Le fichier est trop volumineux. Taille maximale : 5MB', 'error');
      input.value = '';
      return;
    }

    // Vérifier le type de fichier
    if (!file.type.startsWith('image/')) {
      this.showToast('Veuillez sélectionner un fichier image (JPG, PNG, GIF)', 'error');
      input.value = '';
      return;
    }

    // Lire le fichier et le convertir en base64
    const reader = new FileReader();
    reader.onload = (e: ProgressEvent<FileReader>) => {
      const base64String = e.target?.result as string;
      this.photoPreview = base64String;
      
      // Mettre à jour la valeur du formulaire avec le base64
      if (this.form) {
        this.form.patchValue({ photo: base64String });
      }
    };
    reader.onerror = () => {
      this.showToast('Erreur lors de la lecture du fichier', 'error');
    };
    reader.readAsDataURL(file);
  }

  /**
   * Supprime la photo sélectionnée
   */
  removePhoto(): void {
    this.photoPreview = null;
    if (this.form) {
      this.form.patchValue({ photo: null });
    }
    // Réinitialiser l'input file
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    if (fileInput) {
      fileInput.value = '';
    }
  }

  /**
   * Gère les erreurs de chargement d'image
   */
  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.style.display = 'none';
    }
  }

  /**
   * Retourne l'URL de la photo à afficher (photoPreview ou valeur du formulaire)
   */
  getPhotoUrl(): string | null {
    // Priorité à photoPreview (nouvelle photo uploadée)
    if (this.photoPreview) {
      return this.photoPreview;
    }
    
    // Sinon, utiliser la valeur du formulaire
    if (this.form) {
      const photoValue = this.form.get('photo')?.value;
      if (photoValue) {
        const photoStr = String(photoValue);
        // Vérifier si c'est une URL (http ou https) ou base64
        if (
          photoStr.startsWith('http://') || 
          photoStr.startsWith('https://') || 
          photoStr.startsWith('data:image')
        ) {
          return photoStr;
        }
      }
    }
    
    return null;
  }

  /**
   * Collecte toutes les erreurs de validation du formulaire
   */
  getValidationErrors(): Array<{ field: string; label: string; errors: string[] }> {
    const errors: Array<{ field: string; label: string; errors: string[] }> = [];
    
    if (!this.form) {
      return errors;
    }

    // Mapping des noms de champs vers leurs labels
    const fieldLabels: { [key: string]: string } = {
      // Champs communs
      matricule: 'Matricule',
      nom: 'Nom',
      prenom: 'Prénom',
      email: 'Email',
      telephone: 'Téléphone',
      dateNaissance: 'Date de naissance',
      
      // Champs militaires
      grade: 'Grade',
      unite: 'Unité ou section',
      posteAffectation: 'Poste affectation',
      chefPosteId: 'Chef de Poste supervisant',
      statutCompte: 'Statut du compte',
      statut: 'Statut opérationnel',
      notes: 'Notes ou remarques',
      estChefPoste: 'Chef de poste',
      posteChef: 'Poste à diriger',
      dateAffectationChef: 'Date d\'affectation comme chef',
      
      // Champs garde
      militaireId: 'Militaire',
      posteId: 'Poste',
      dateGarde: 'Date de la garde',
      heureDebut: 'Heure de début',
      heureFin: 'Heure de fin',
      fonctionJour: 'Fonction',
      heurePrevue: 'Heure prévue d\'arrivée',
      commentaire: 'Commentaire',
      heureArrivee: 'Heure d\'arrivée réelle',
      
      // Champs chef de poste
      genre: 'Genre',
      poste: 'Poste à affecter',
      dateAffectation: 'Date d\'affectation',
      quartTravail: 'Quart de travail',
      
      // Champs poste
      codePoste: 'Code poste',
      type: 'Type',
      description: 'Description',
    };

    // Parcourir tous les contrôles du formulaire
    Object.keys(this.form.controls).forEach((key) => {
      const control = this.form!.get(key);
      if (control && control.invalid && control.touched) {
        const controlErrors: string[] = [];
        
        if (control.errors) {
          const errors = control.errors;
          Object.keys(errors).forEach((errorKey) => {
            switch (errorKey) {
              case 'required':
                controlErrors.push('Ce champ est obligatoire');
                break;
              case 'email':
                controlErrors.push('Format d\'email invalide');
                break;
              case 'minlength':
                if (errors['minlength'] && typeof errors['minlength'] === 'object' && 'requiredLength' in errors['minlength']) {
                  controlErrors.push(`Minimum ${errors['minlength'].requiredLength} caractères requis`);
                }
                break;
              case 'maxlength':
                if (errors['maxlength'] && typeof errors['maxlength'] === 'object' && 'requiredLength' in errors['maxlength']) {
                  controlErrors.push(`Maximum ${errors['maxlength'].requiredLength} caractères autorisés`);
                }
                break;
              case 'pattern':
                controlErrors.push('Format invalide');
                break;
              case 'telephoneSenegalais':
                if (errors['telephoneSenegalais'] && typeof errors['telephoneSenegalais'] === 'object' && 'message' in errors['telephoneSenegalais']) {
                  controlErrors.push((errors['telephoneSenegalais'] as { message: string }).message || 'Numéro de téléphone invalide');
                } else {
                  controlErrors.push('Numéro de téléphone invalide');
                }
                break;
              case 'heureFinInvalid':
                controlErrors.push('L\'heure de fin doit être supérieure à l\'heure de début');
                break;
              case 'min':
                if (errors['min'] && typeof errors['min'] === 'object' && 'min' in errors['min']) {
                  controlErrors.push(`La valeur minimale est ${errors['min'].min}`);
                }
                break;
              case 'max':
                if (errors['max'] && typeof errors['max'] === 'object' && 'max' in errors['max']) {
                  controlErrors.push(`La valeur maximale est ${errors['max'].max}`);
                }
                break;
              default:
                controlErrors.push(`Erreur: ${errorKey}`);
            }
          });
        }
        
        if (controlErrors.length > 0) {
          errors.push({
            field: key,
            label: fieldLabels[key] || key,
            errors: controlErrors,
          });
        }
      }
    });

    return errors;
  }

  /**
   * Vérifie si le formulaire a des erreurs de validation
   */
  hasValidationErrors(): boolean {
    if (!this.form) {
      return false;
    }
    
    // Marquer tous les champs comme touchés pour afficher les erreurs
    if (this.form.invalid) {
      this.form.markAllAsTouched();
    }
    
    return this.getValidationErrors().length > 0;
  }

  /**
   * Collecte les erreurs de validation pour le formulaire "Ajouter garde"
   */
  getGardeValidationErrors(): Array<{ field: string; label: string; error: string }> {
    const errors: Array<{ field: string; label: string; error: string }> = [];
    
    if (!this.nouvelleGardeTemp) {
      return errors;
    }

    const fieldLabels: { [key: string]: string } = {
      posteId: 'Poste de garde',
      dateGarde: 'Date de la garde',
      heureDebut: 'Heure de début',
      heureFin: 'Heure de fin',
    };

    // Vérifier le poste
    if (!this.nouvelleGardeTemp.posteId || this.nouvelleGardeTemp.posteId === null) {
      errors.push({
        field: 'posteId',
        label: fieldLabels['posteId'],
        error: 'Ce champ est obligatoire'
      });
    }

    // Vérifier la date
    if (!this.nouvelleGardeTemp.dateGarde || 
        typeof this.nouvelleGardeTemp.dateGarde !== 'string' ||
        this.nouvelleGardeTemp.dateGarde.trim() === '') {
      errors.push({
        field: 'dateGarde',
        label: fieldLabels['dateGarde'],
        error: 'Ce champ est obligatoire'
      });
    } else {
      // Vérifier que la date est dans le futur
      const dateGarde = new Date(this.nouvelleGardeTemp.dateGarde);
      const aujourdhui = new Date();
      aujourdhui.setHours(0, 0, 0, 0);
      if (dateGarde < aujourdhui) {
        errors.push({
          field: 'dateGarde',
          label: fieldLabels['dateGarde'],
          error: 'La date de garde doit être dans le futur'
        });
      }
    }

    // Vérifier l'heure de début
    if (!this.nouvelleGardeTemp.heureDebut || 
        typeof this.nouvelleGardeTemp.heureDebut !== 'string' ||
        this.nouvelleGardeTemp.heureDebut.trim() === '') {
      errors.push({
        field: 'heureDebut',
        label: fieldLabels['heureDebut'],
        error: 'Ce champ est obligatoire'
      });
    }

    // Vérifier l'heure de fin
    if (!this.nouvelleGardeTemp.heureFin || 
        typeof this.nouvelleGardeTemp.heureFin !== 'string' ||
        this.nouvelleGardeTemp.heureFin.trim() === '') {
      errors.push({
        field: 'heureFin',
        label: fieldLabels['heureFin'],
        error: 'Ce champ est obligatoire'
      });
    } else if (this.nouvelleGardeTemp.heureDebut && 
               this.nouvelleGardeTemp.heureFin &&
               this.nouvelleGardeTemp.heureFin <= this.nouvelleGardeTemp.heureDebut) {
      errors.push({
        field: 'heureFin',
        label: fieldLabels['heureFin'],
        error: 'L\'heure de fin doit être supérieure à l\'heure de début'
      });
    }

    return errors;
  }

  /**
   * Vérifie si le formulaire "Ajouter garde" a des erreurs
   */
  hasGardeValidationErrors(): boolean {
    return this.getGardeValidationErrors().length > 0;
  }
}
