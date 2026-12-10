import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';
import { Login } from './features/auth/login/login';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render a router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });

  it('loads Home at the root and redirects unknown routes there', () => {
    expect(routes).toHaveLength(3);
    expect(routes[0]).toMatchObject({ path: '', pathMatch: 'full' });
    expect(routes[1]).toMatchObject({ path: 'login' });
    expect(routes[2]).toMatchObject({ path: '**', redirectTo: '' });
  });

  it('navigates to the Login component when account access is clicked', async () => {
    const harness = await RouterTestingHarness.create('/');
    const loginControl = harness.routeNativeElement?.querySelector<HTMLElement>(
      '[data-action="login"]',
    );

    expect(loginControl).not.toBeNull();
    if (!loginControl) return;

    loginControl.click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/login');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(Login);
  });
});
