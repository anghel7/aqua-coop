import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeService } from '../../../../core/theme/theme.service';
import { ThemeMenu } from './theme-menu';

describe('ThemeMenu', () => {
  let dark$: BehaviorSubject<BreakpointState>;
  let storage: Storage;
  let fixture: ComponentFixture<ThemeMenu>;
  let button: HTMLButtonElement;

  const press = async (key: string) => {
    button.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
  };

  const getOption = (label: string): HTMLElement => {
    const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(
      (item) => item.textContent?.includes(label),
    );

    if (!option) {
      throw new Error(`No se encontró la opción "${label}"`);
    }

    return option;
  };

  beforeEach(async () => {
    dark$ = new BehaviorSubject<BreakpointState>({ matches: false, breakpoints: {} });
    storage = document.defaultView!.localStorage;
    storage.clear();

    await TestBed.configureTestingModule({
      imports: [ThemeMenu],
      providers: [
        {
          provide: BreakpointObserver,
          useValue: { observe: () => dark$ },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ThemeMenu);
    button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')!;
    fixture.detectChanges();
    await fixture.whenStable();
    button.focus();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('empieza cerrado', () => {
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(0);
  });

  it('muestra Sistema y los dos grupos', async () => {
    button.click();
    await fixture.whenStable();

    const options = document.querySelectorAll('[role="option"]');
    const groups = Array.from(document.querySelectorAll<HTMLElement>('[role="group"]'));

    expect(options).toHaveLength(7);
    expect(groups).toHaveLength(2);
    expect(
      groups.map(
        (group) =>
          document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent?.trim() ??
          '',
      ),
    ).toEqual(['Claros', 'Oscuros']);
    expect(groups.map((group) => group.querySelectorAll('[role="option"]').length)).toEqual([3, 3]);
  });

  it('marca la opción activa', async () => {
    button.click();
    await fixture.whenStable();

    expect(getOption('Sistema').getAttribute('aria-selected')).toBe('true');
  });

  it('elige con clic', async () => {
    const service = TestBed.inject(ThemeService);

    button.click();
    await fixture.whenStable();
    getOption('Nord').click();
    await fixture.whenStable();

    expect(service.preference()).toBe('nord');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('se abre con el teclado', async () => {
    await press('ArrowDown');

    expect(document.querySelectorAll('[role="option"]')).toHaveLength(7);
  });

  it('las flechas no cambian el tema', async () => {
    const service = TestBed.inject(ThemeService);

    button.click();
    await fixture.whenStable();
    const activeBefore = button.getAttribute('aria-activedescendant');
    await press('ArrowDown');

    expect(button.getAttribute('aria-activedescendant')).not.toBe(activeBefore);
    expect(service.preference()).toBe('system');
  });

  it('elige con Enter', async () => {
    const service = TestBed.inject(ThemeService);

    button.click();
    await fixture.whenStable();
    await press('ArrowDown');
    await press('Enter');

    expect(service.preference()).toBe('light');
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('Escape cierra sin cambiar', async () => {
    const service = TestBed.inject(ThemeService);

    button.click();
    await fixture.whenStable();
    await press('Escape');

    expect(service.preference()).toBe('system');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('elegir el tema activo solo cierra', async () => {
    const service = TestBed.inject(ThemeService);
    service.setPreference('nord');

    button.click();
    await fixture.whenStable();
    getOption('Nord').click();
    await fixture.whenStable();

    expect(service.preference()).toBe('nord');
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});
