import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpBillingComponent } from './exp-billing.component';

describe('ExpBillingComponent', () => {
  let component: ExpBillingComponent;
  let fixture: ComponentFixture<ExpBillingComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpBillingComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpBillingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
