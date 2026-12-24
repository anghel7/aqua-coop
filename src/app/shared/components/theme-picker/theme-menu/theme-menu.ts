import { Combobox, ComboboxPopup, ComboboxWidget } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import { OverlayModule } from '@angular/cdk/overlay';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ThemeService } from '../../../../core/theme/theme.service';
import { THEMES, ThemePreference } from '../../../../core/theme/themes';

@Component({
  selector: 'app-theme-menu',
  imports: [Combobox, ComboboxPopup, ComboboxWidget, Listbox, Option, OverlayModule],
  templateUrl: './theme-menu.html',
})
export class ThemeMenu {
  protected readonly theme = inject(ThemeService);
  protected readonly expanded = signal(false);
  protected readonly optionClass =
    'flex cursor-pointer items-center justify-between gap-2 rounded-field px-3 py-1.5 ' +
    'hover:bg-base-200 data-[active=true]:bg-neutral data-[active=true]:text-neutral-content';
  protected readonly groups = [
    { id: 'light', label: 'Claros', themes: THEMES.filter((t) => t.group === 'light') },
    { id: 'dark', label: 'Oscuros', themes: THEMES.filter((t) => t.group === 'dark') },
  ];
  private readonly trigger = viewChild.required<string, ElementRef<HTMLButtonElement>>('trigger', {
    read: ElementRef,
  });

  protected choose([preference]: ThemePreference[]): void {
    if (!preference) return;
    this.theme.setPreference(preference);
    this.close();
  }

  protected onClick(event: Event): void {
    if ((event.target as Element).closest('[role=option]')) this.close();
  }

  protected close(): void {
    this.expanded.set(false);
    this.trigger().nativeElement.focus();
  }
}
