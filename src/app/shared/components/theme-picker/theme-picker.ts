import { Component, inject, input } from '@angular/core';
import { ThemeService } from '../../../core/theme/theme.service';
import { SYSTEM_THEMES, ThemePreference } from '../../../core/theme/themes';
import { ThemeMenu } from './theme-menu';

@Component({
  selector: 'app-theme-picker',
  imports: [ThemeMenu],
  templateUrl: './theme-picker.html',
})
export class ThemePicker {
  readonly variant = input<'toggle' | 'menu'>('toggle');

  protected readonly SYSTEM_THEMES = SYSTEM_THEMES;
  protected readonly themeService = inject(ThemeService);

  protected setPreference(preference: ThemePreference): void {
    this.themeService.setPreference(preference);
  }
}
