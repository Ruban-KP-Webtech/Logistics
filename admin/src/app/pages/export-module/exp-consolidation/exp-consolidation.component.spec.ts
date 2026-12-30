import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpConsolidationComponent } from './exp-consolidation.component';

describe('ExpConsolidationComponent', () => {
  let component: ExpConsolidationComponent;
  let fixture: ComponentFixture<ExpConsolidationComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpConsolidationComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpConsolidationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
