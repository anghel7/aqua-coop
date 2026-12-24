import { Component, inject, input } from '@angular/core';
import { ThemeService } from '../../../core/theme/theme.service';
import { SYSTEM_THEMES, ThemePreference } from '../../../core/theme/themes';
import { ThemeMenu } from './theme-menu';

@Component({
  selector: 'app-theme-picker',
  imports: [ThemeMenu],
  template: `
    @if (variant() === 'menu') {
      @defer (on immediate) {
        <app-theme-menu />
      } @placeholder {
        <span class="btn btn-ghost btn-sm" aria-hidden="true">Tema</span>
      }
    } @else {
      <div class="flex items-center gap-1" role="group" aria-label="Tema visual">
        <button
          class="btn btn-square btn-sm"
          [class.btn-neutral]="themeService.group() === 'light'"
          [class.btn-active]="themeService.group() === 'light'"
          [class.btn-ghost]="themeService.group() !== 'light'"
          [attr.aria-pressed]="themeService.group() === 'light'"
          type="button"
          data-action="theme-light"
          aria-label="Tema claro"
          (click)="setPreference(SYSTEM_THEMES.light)"
        >
          <svg viewBox="0 0 24 24" class="size-4 fill-none stroke-current" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path
              d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"
            />
          </svg>
        </button>
        <button
          class="btn btn-square btn-sm"
          [class.btn-neutral]="themeService.group() === 'dark'"
          [class.btn-active]="themeService.group() === 'dark'"
          [class.btn-ghost]="themeService.group() !== 'dark'"
          [attr.aria-pressed]="themeService.group() === 'dark'"
          type="button"
          data-action="theme-dark"
          aria-label="Tema oscuro"
          (click)="setPreference(SYSTEM_THEMES.dark)"
        >
          <svg viewBox="0 0 24 24" class="size-4 fill-none stroke-current" aria-hidden="true">
            <path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z" />
          </svg>
        </button>
      </div>
    }
  `,
})
export class ThemePicker {
  readonly variant = input<'toggle' | 'menu'>('toggle');

  protected readonly SYSTEM_THEMES = SYSTEM_THEMES;
  protected readonly themeService = inject(ThemeService);

  protected setPreference(preference: ThemePreference): void {
    this.themeService.setPreference(preference);
  }
}
