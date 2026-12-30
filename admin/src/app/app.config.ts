import { ApplicationConfig, provideZoneChangeDetection, LOCALE_ID  } from '@angular/core';
import { provideRouter, RouteReuseStrategy } from '@angular/router';
import { PageTabsReuseStrategy } from './services/page-tabs/page-tabs.service';
import { routes } from './app.routes';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideClientHydration } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideToastr } from 'ngx-toastr';
import { DatePipe, registerLocaleData } from '@angular/common';
import localeIn from '@angular/common/locales/en-IN';
import { TINYMCE_SCRIPT_SRC } from '@tinymce/tinymce-angular';   // ← ADD


registerLocaleData(localeIn);


export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    { provide: RouteReuseStrategy, useClass: PageTabsReuseStrategy },   // open-page tabs keep each page alive
    provideClientHydration(),
    provideAnimations(),
    provideHttpClient(withFetch()), // ✅ Added withFetch herea
    provideToastr(),
    provideAnimationsAsync(),
    DatePipe,
    { provide: LOCALE_ID, useValue: 'en-IN' },
    { provide: TINYMCE_SCRIPT_SRC, useValue: 'tinymce/tinymce.min.js' }  // ← ADD

  ]
};
