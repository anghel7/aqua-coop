import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, vi } from 'vitest';
import { Login } from '../auth/login/login';
import { Home } from './home';

describe('Home', () => {
  let component: Home;
  let fixture: ComponentFixture<Home>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([{ path: 'login', component: Login }])],
    }).compileComponents();

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the OTB identity, quick query, and support actions', () => {
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#account-code');

    expect(root.textContent).toContain('OTB Villa Esperanza');
    expect(root.textContent).toContain('Sistema de Agua Potable y Alcantarillado');
    expect(root.textContent).toContain('OTB Villa Esperanza — Agua Potable y Alcantarillado');
    expect(root.textContent).toContain(
      'Consulta tu consumo, genera tu QR de pago y mantente informado sin hacer filas.',
    );
    expect(root.textContent).toContain('Consulta rápida sin contraseña');
    expect(root.querySelector('label[for="account-code"]')?.textContent).toContain(
      'N° de Medidor o Código de Socio',
    );
    expect(input?.getAttribute('inputmode')).toBe('numeric');
    expect(input?.placeholder).toBe('N° de Medidor o Código de Socio (Ej: 1045)');
    expect(root.textContent).toContain('Consultar Deuda / Pagar con QR');
    expect(root.textContent).toContain('Ingresar a mi cuenta (Socios / Lecturadores)');
    expect(root.textContent).toContain('¿Viste una fuga de agua en la calle?');
    expect(root.textContent).toContain('Repórtala aquí');
    expect(
      root.querySelector('[aria-label="Contactar por WhatsApp con el encargado de la OTB"]'),
    ).not.toBeNull();
  });

  it('logs a consultation with the entered meter or member code', () => {
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#account-code');
    const consultButton = root.querySelector<HTMLButtonElement>('[data-action="consult"]');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    expect(input).not.toBeNull();
    expect(consultButton).not.toBeNull();
    if (!input || !consultButton) return;

    input.value = '1045';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    consultButton.click();

    expect(log).toHaveBeenCalledWith('consultDebt', '1045');
  });

  it('keeps login, leak, and WhatsApp actions presentation-only', () => {
    const root = fixture.nativeElement as HTMLElement;
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const loginButton = root.querySelector<HTMLElement>('[data-action="login"]');
    const leakButton = root.querySelector<HTMLButtonElement>('[data-action="leak"]');
    const whatsappButton = root.querySelector<HTMLButtonElement>('[data-action="whatsapp"]');

    expect(loginButton).not.toBeNull();
    expect(leakButton).not.toBeNull();
    expect(whatsappButton).not.toBeNull();
    loginButton?.click();
    leakButton?.click();
    whatsappButton?.click();

    expect(log).toHaveBeenCalledTimes(3);
  });

  it('shows the offline banner only when its preview is toggled on', () => {
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).not.toContain('Sin conexión a internet');
    root.querySelector<HTMLButtonElement>('[data-action="offline-preview"]')?.click();
    fixture.detectChanges();

    expect(root.textContent).toContain('Sin conexión a internet');
  });
});
