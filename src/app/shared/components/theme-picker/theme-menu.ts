import { Combobox, ComboboxPopup, ComboboxWidget } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import { OverlayModule } from '@angular/cdk/overlay';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ThemeService } from '../../../core/theme/theme.service';
import { THEMES, ThemePreference } from '../../../core/theme/themes';

@Component({
  selector: 'app-theme-menu',
  imports: [Combobox, ComboboxPopup, ComboboxWidget, Listbox, Option, OverlayModule],
  template: `
    <button
      #trigger
      ngCombobox
      #combobox="ngCombobox"
      [(expanded)]="expanded"
      type="button"
      class="btn btn-ghost btn-sm"
      aria-label="Tema visual"
    >
      Tema
    </button>
    <ng-template ngComboboxPopup [combobox]="combobox">
      <ng-template
        [cdkConnectedOverlay]="{ origin: trigger, usePopover: 'inline' }"
        [cdkConnectedOverlayOpen]="true"
      >
        <div
          ngComboboxWidget
          ngListbox
          #listbox="ngListbox"
          aria-label="Tema visual"
          focusMode="activedescendant"
          selectionMode="explicit"
          [activeDescendant]="listbox.activeDescendant()"
          [value]="[theme.preference()]"
          (valueChange)="choose($event)"
          (click)="onClick($event)"
          (keydown.enter)="close()"
          class="menu w-56 rounded-box border border-base-300 bg-base-100 text-base-content shadow-lg"
        >
          <div ngOption value="system" label="Sistema" [class]="optionClass">
            <span>Sistema</span>
            @if (theme.preference() === 'system') {
              <span aria-hidden="true">✓</span>
            }
          </div>
          @for (g of groups; track g.id) {
            <div role="group" [attr.aria-labelledby]="'g-' + g.id">
              <span class="menu-title block" [id]="'g-' + g.id">{{ g.label }}</span>
              @for (t of g.themes; track t.id) {
                <div ngOption [value]="t.id" [label]="t.label" [class]="optionClass">
                  <span>{{ t.label }}</span>
                  @if (theme.preference() === t.id) {
                    <span aria-hidden="true">✓</span>
                  }
                </div>
              }
            </div>
          }
        </div>
      </ng-template>
    </ng-template>
  `,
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
