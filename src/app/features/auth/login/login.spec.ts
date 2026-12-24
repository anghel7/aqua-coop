import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the AquaCoop login content and responsive copy', () => {
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('AquaCoop');
    expect(root.textContent).toContain('Agua para todos, gestionada por todos.');
    expect(root.textContent).toContain(
      'Registra socios, conexiones, lecturas y cobros de la cooperativa desde un solo lugar.',
    );
    expect(root.textContent).toContain('Socios, conexiones, lecturas y cobros en un solo lugar.');
    expect(root.textContent).toContain('1.240');
    expect(root.textContent).toContain('socios activos');
    expect(root.textContent).toContain('1.586');
    expect(root.textContent).toContain('conexiones');
    expect(root.textContent).toContain('12');
    expect(root.textContent).toContain('sectores de ruta');
    expect(root.textContent).toContain('Bienvenido de nuevo');
    expect(root.textContent).toContain('Inicia sesión');
    expect(root.textContent).toContain(
      'Ingresa con la cuenta que te asignó el administrador de la cooperativa.',
    );
    expect(root.textContent).toContain('Recordarme');
    expect(root.textContent).toContain('¿Olvidaste tu contraseña?');
    expect(root.textContent).toContain('Iniciar sesión');
    expect(root.textContent).toContain(
      'Acceso solo para personal autorizado: Administrador, Cajero y Lector de medidores.',
    );
    expect(root.textContent).toContain('© 2026 AquaCoop · v1.0');
  });

  it('uses DaisyUI components in a responsive layout and hides decorative icons', () => {
    const root = fixture.nativeElement as HTMLElement;
    const page = root.querySelector<HTMLElement>('.login-page');

    expect(page?.classList.contains('grid')).toBe(true);
    expect(page?.classList.contains('grid-cols-1')).toBe(true);
    expect(page?.classList.contains('lg:grid-cols-[1.2fr_1fr]')).toBe(true);
    expect(page?.getAttribute('lang')).toBe('es');
    expect(root.querySelector('.hero')).not.toBeNull();
    expect(
      root.querySelector('.hero-content')?.classList.contains('lg:min-h-[calc(100dvh-0.5rem)]'),
    ).toBe(true);
    expect(root.querySelector('.hero')?.classList.contains('min-h-[34svh]')).toBe(true);
    expect(root.querySelector('#brand-title')?.classList.contains('text-3xl')).toBe(true);
    expect(
      [...root.querySelectorAll('.hero > svg circle')].filter((arc) =>
        arc.classList.contains('lg:block'),
      ),
    ).toHaveLength(4);
    expect(root.querySelector('.card')).not.toBeNull();
    expect(root.querySelector('.card')?.classList.contains('mx-auto')).toBe(true);
    expect(root.querySelector('main')?.classList.contains('grid-rows-[1fr_auto]')).toBe(true);
    expect(root.querySelector('#email')?.closest('.input')).not.toBeNull();
    expect(root.querySelector('#remember.checkbox')).not.toBeNull();
    expect(root.querySelector('.btn-primary')).not.toBeNull();
    expect(root.querySelector('.alert[role="alert"]')).not.toBeNull();
    expect(root.querySelector('.alert span.text-info-content')).not.toBeNull();
    expect(
      [...root.querySelectorAll('svg')].every(
        (icon) => icon.getAttribute('aria-hidden') === 'true',
      ),
    ).toBe(true);
  });

  it('shows native login controls with the requested initial state', () => {
    const root = fixture.nativeElement as HTMLElement;
    const email = root.querySelector<HTMLInputElement>('#email');
    const password = root.querySelector<HTMLInputElement>('#password');
    const remember = root.querySelector<HTMLInputElement>('#remember');

    expect(root.querySelector('label[for="email"]')?.textContent).toContain('Correo electrónico');
    expect(email?.type).toBe('email');
    expect(email?.placeholder).toBe('cajero@aquacoop.bo');
    expect(root.querySelector('label[for="password"]')?.textContent).toContain('Contraseña');
    expect(password?.type).toBe('password');
    expect(remember?.type).toBe('checkbox');
    expect(remember?.checked).toBe(true);
    expect(root.querySelectorAll('svg').length).toBeGreaterThanOrEqual(5);
  });

  it('keeps the visual buttons inert', () => {
    const root = fixture.nativeElement as HTMLElement;
    const password = root.querySelector<HTMLInputElement>('#password');
    const initialThemeClass = root.querySelector<HTMLElement>('.login-page')?.className;

    expect(password).not.toBeNull();
    root.querySelector<HTMLButtonElement>('[data-action="toggle-password"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="theme-dark"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="sign-in"]')?.click();

    expect(password?.type).toBe('password');
    expect(root.querySelector<HTMLElement>('.login-page')?.className).toBe(initialThemeClass);
  });
});
