import { Injectable } from '@angular/core';

declare var bootstrap: any;


@Injectable({
  providedIn: 'root'
})
export class TooltipService {

  constructor() { }


  initializeTooltips(selector: string = '[data-bs-toggle="tooltip"]'): void {
    const tooltipTriggerList = document.querySelectorAll(selector);
    tooltipTriggerList.forEach((tooltipTriggerEl) => {
      // Destroy any existing tooltip instance
      const existingTooltip = bootstrap.Tooltip.getInstance(tooltipTriggerEl);
      if (existingTooltip) {
        existingTooltip.dispose();
      }

      // Create new tooltip
      new bootstrap.Tooltip(tooltipTriggerEl);
    });
  }
}
