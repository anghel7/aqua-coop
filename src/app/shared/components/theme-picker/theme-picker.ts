import { Component, input } from '@angular/core';
import { ThemeMenu } from './theme-menu/theme-menu';
import { ThemeToggle } from './theme-toggle/theme-toggle';

@Component({
  selector: 'app-theme-picker',
  imports: [ThemeMenu, ThemeToggle],
  templateUrl: './theme-picker.html',
})
export class ThemePicker {
  readonly variant = input<'toggle' | 'menu'>('toggle');
}
