import { Component, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

export type HomeAction =
  | { type: 'consultDebt'; identifier: string }
  | { type: 'openLogin' }
  | { type: 'reportLeak' }
  | { type: 'openWhatsapp' };

@Component({
  imports: [RouterLink],
  selector: 'app-home',
  styleUrl: './home.css',
  templateUrl: './home.html',
})
export class Home {
  readonly action = output<HomeAction>();
  readonly query = signal('');
  readonly showOfflineBanner = signal(false);

  onQueryInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.query.set(event.target.value);
    }
  }

  consultDebt(): void {
    const identifier = this.query();
    this.action.emit({ type: 'consultDebt', identifier });
    console.log('consultDebt', identifier);
  }

  openLogin(): void {
    this.action.emit({ type: 'openLogin' });
    console.log('openLogin');
  }

  reportLeak(): void {
    this.action.emit({ type: 'reportLeak' });
    console.log('reportLeak');
  }

  openWhatsapp(): void {
    this.action.emit({ type: 'openWhatsapp' });
    console.log('openWhatsapp');
  }

  toggleOfflinePreview(): void {
    this.showOfflineBanner.update((visible) => !visible);
  }
}
