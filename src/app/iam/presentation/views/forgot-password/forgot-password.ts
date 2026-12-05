import {Component, inject} from '@angular/core';
import {Router} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {AuthCard} from '../../components/auth-card/auth-card';

/**
 * Password recovery. There is no email service to prove who owns an account, so a forgotten
 * password is restored by an administrator instead of being reset from this screen.
 */
@Component({
  selector: 'app-forgot-password',
  imports: [TranslatePipe, AuthCard],
  templateUrl: './forgot-password.html',
  styleUrl: '../../styles/auth-forms.css'
})
export class ForgotPassword {
  private readonly router = inject(Router);

  protected navigateToSignIn(): void {
    this.router.navigate(['/sign-in']).then();
  }
}
