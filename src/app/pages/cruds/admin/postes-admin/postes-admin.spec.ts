import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PostesAdmin } from './postes-admin';

describe('PostesAdmin', () => {
  let component: PostesAdmin;
  let fixture: ComponentFixture<PostesAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostesAdmin]
    })
    .compileComponents();

    fixture = TestBed.createComponent(PostesAdmin);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
