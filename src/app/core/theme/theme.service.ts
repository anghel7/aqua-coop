import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT, Service, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  SYSTEM_THEMES,
  THEMES,
  THEME_STORAGE_KEY,
  ThemePreference,
  isThemePreference,
} from './themes';

@Service()
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly systemDark = toSignal(
    inject(BreakpointObserver).observe('(prefers-color-scheme: dark)'),
    { requireSync: true },
  );
  private readonly _preference = signal<ThemePreference>(this.readPreference());

  readonly preference = this._preference.asReadonly();
  readonly theme = computed(() => {
    const preference = this._preference();
    return preference === 'system'
      ? SYSTEM_THEMES[this.systemDark().matches ? 'dark' : 'light']
      : preference;
  });
  readonly group = computed(() => THEMES.find((theme) => theme.id === this.theme())!.group);

  constructor() {
    effect(() => this.document.documentElement.setAttribute('data-theme', this.theme()));
  }

  setPreference(preference: ThemePreference): void {
    this._preference.set(preference);
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Almacenamiento bloqueado: el tema cambia, pero no se recuerda.
    }
  }

  private readPreference(): ThemePreference {
    try {
      const saved = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY) ?? null;
      return isThemePreference(saved) ? saved : 'system';
    } catch {
      return 'system';
    }
  }
}
