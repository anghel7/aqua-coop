import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeService } from '../../../core/theme/theme.service';
import { ThemePicker } from './theme-picker';

describe('ThemePicker', () => {
  let dark$: BehaviorSubject<BreakpointState>;
  let storage: Storage;
  let fixture: ComponentFixture<ThemePicker>;

  beforeEach(async () => {
    dark$ = new BehaviorSubject<BreakpointState>({ matches: false, breakpoints: {} });
    storage = document.defaultView!.localStorage;
    storage.clear();

    await TestBed.configureTestingModule({
      imports: [ThemePicker],
      providers: [
        {
          provide: BreakpointObserver,
          useValue: { observe: () => dark$ },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ThemePicker);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('muestra sol y luna por defecto', () => {
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[role="group"][aria-label="Tema visual"]')).not.toBeNull();
    expect(root.querySelector('button[aria-label="Tema claro"]')).not.toBeNull();
    expect(root.querySelector('button[aria-label="Tema oscuro"]')).not.toBeNull();
  });

  it('resalta el modo del equipo', () => {
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[aria-label="Tema claro"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(root.querySelector('[aria-label="Tema oscuro"]')?.getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('la luna pone dracula', () => {
    const root = fixture.nativeElement as HTMLElement;
    const service = TestBed.inject(ThemeService);

    root.querySelector<HTMLButtonElement>('[data-action="theme-dark"]')?.click();
    fixture.detectChanges();

    expect(service.preference()).toBe('dracula');
    expect(root.querySelector('[aria-label="Tema claro"]')?.getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(root.querySelector('[aria-label="Tema oscuro"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('el sol pone light', () => {
    const root = fixture.nativeElement as HTMLElement;
    const service = TestBed.inject(ThemeService);

    root.querySelector<HTMLButtonElement>('[data-action="theme-light"]')?.click();

    expect(service.preference()).toBe('light');
  });

  it('resalta el sol con Nord activo', () => {
    const service = TestBed.inject(ThemeService);

    service.setPreference('nord');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[aria-label="Tema claro"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(service.preference()).toBe('nord');
  });

  it('muestra el menú cuando variant es menu', async () => {
    fixture.componentRef.setInput('variant', 'menu');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => expect(root.querySelector('app-theme-menu')).not.toBeNull());
    expect(root.querySelector('[aria-label="Tema claro"]')).toBeNull();
    expect(root.querySelector('[aria-label="Tema oscuro"]')).toBeNull();
  });
});
