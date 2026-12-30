import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpBillLandingComponent } from './exp-bill-landing.component';

describe('ExpBillLandingComponent', () => {
  let component: ExpBillLandingComponent;
  let fixture: ComponentFixture<ExpBillLandingComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpBillLandingComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpBillLandingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
