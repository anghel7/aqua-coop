import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let dark$: BehaviorSubject<BreakpointState>;
  let storage: Storage;
  let html: HTMLElement;

  const configureThemeService = () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: BreakpointObserver,
          useValue: { observe: () => dark$ },
        },
      ],
    });
  };

  beforeEach(() => {
    dark$ = new BehaviorSubject<BreakpointState>({ matches: false, breakpoints: {} });
    storage = document.defaultView!.localStorage;
    storage.clear();
    html = document.documentElement;
    configureThemeService();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('usa Sistema en la primera visita', () => {
    const service = TestBed.inject(ThemeService);

    TestBed.tick();

    expect(service.preference()).toBe('system');
    expect(service.theme()).toBe('light');
    expect(html.getAttribute('data-theme')).toBe('light');
  });

  it('usa dracula si el equipo está en oscuro', () => {
    dark$.next({ matches: true, breakpoints: {} });

    const service = TestBed.inject(ThemeService);

    expect(service.theme()).toBe('dracula');
    expect(service.group()).toBe('dark');
  });

  it('sigue al equipo mientras está en Sistema', () => {
    const service = TestBed.inject(ThemeService);

    dark$.next({ matches: true, breakpoints: {} });

    expect(service.theme()).toBe('dracula');
  });

  it('un tema fijo ignora al equipo', () => {
    const service = TestBed.inject(ThemeService);

    service.setPreference('nord');
    dark$.next({ matches: true, breakpoints: {} });

    expect(service.theme()).toBe('nord');
  });

  it('guarda y recupera la elección', () => {
    const service = TestBed.inject(ThemeService);

    service.setPreference('night');

    expect(storage.getItem('aquacoop-theme')).toBe('night');

    TestBed.resetTestingModule();
    configureThemeService();
    const newService = TestBed.inject(ThemeService);

    expect(newService.preference()).toBe('night');
  });

  it('descarta un valor desconocido', () => {
    storage.setItem('aquacoop-theme', 'retro');

    const service = TestBed.inject(ThemeService);

    expect(service.preference()).toBe('system');
  });

  it('funciona con localStorage bloqueado', () => {
    vi.spyOn(Object.getPrototypeOf(storage), 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Object.getPrototypeOf(storage), 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    const service = TestBed.inject(ThemeService);

    expect(() => service.setPreference('dim')).not.toThrow();
    expect(service.theme()).toBe('dim');
  });
});
