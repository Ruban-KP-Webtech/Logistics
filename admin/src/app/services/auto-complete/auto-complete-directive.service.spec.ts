import { TestBed } from '@angular/core/testing';

import { AutoCompleteDirectiveService } from './auto-complete-directive.service';

describe('AutoCompleteDirectiveService', () => {
  let service: AutoCompleteDirectiveService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AutoCompleteDirectiveService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
