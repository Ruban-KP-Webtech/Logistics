import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ImpBillingComponent } from './imp-billing.component';

describe('ImpBillingComponent', () => {
  let component: ImpBillingComponent;
  let fixture: ComponentFixture<ImpBillingComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImpBillingComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ImpBillingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
