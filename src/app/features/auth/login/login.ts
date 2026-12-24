import { Component } from '@angular/core';
import { ThemePicker } from '../../../shared/components/theme-picker/theme-picker';

@Component({
  imports: [ThemePicker],
  selector: 'app-login',
  templateUrl: './login.html',
})
export class Login {}
