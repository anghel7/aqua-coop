import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

    expect(root.querySelector('app-theme-toggle')).not.toBeNull();
    expect(root.querySelector('app-theme-menu')).toBeNull();
  });

  it('muestra el menú cuando variant es menu', async () => {
    fixture.componentRef.setInput('variant', 'menu');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => expect(root.querySelector('app-theme-menu')).not.toBeNull());
    expect(root.querySelector('app-theme-toggle')).toBeNull();
  });
});
