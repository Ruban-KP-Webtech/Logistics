import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpCoveringLetterComponent } from './exp-covering-letter.component';

describe('ExpCoveringLetterComponent', () => {
  let component: ExpCoveringLetterComponent;
  let fixture: ComponentFixture<ExpCoveringLetterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpCoveringLetterComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpCoveringLetterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
