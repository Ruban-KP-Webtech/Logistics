import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpContractComponent } from './exp-contract.component';

describe('ExpContractComponent', () => {
  let component: ExpContractComponent;
  let fixture: ComponentFixture<ExpContractComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpContractComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpContractComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
