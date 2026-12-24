import { Component, inject } from '@angular/core';
import { ThemeService } from '../../../../core/theme/theme.service';
import { SYSTEM_THEMES, ThemePreference } from '../../../../core/theme/themes';

@Component({
  selector: 'app-theme-toggle',
  templateUrl: './theme-toggle.html',
})
export class ThemeToggle {
  protected readonly SYSTEM_THEMES = SYSTEM_THEMES;
  protected readonly themeService = inject(ThemeService);

  protected setPreference(preference: ThemePreference): void {
    this.themeService.setPreference(preference);
  }
}
