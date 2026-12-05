import {inject, Injectable} from '@angular/core';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Observable, switchMap, throwError} from 'rxjs';
import {catchError, map} from 'rxjs/operators';
import {BaseApi} from '../../shared/infrastructure/base-api';
import {environment} from '../../../environments/environment';
import {UserAccount} from '../domain/model/user-account.entity';
import {UserStatus} from '../domain/model/user-status';
import {AccountType} from '../domain/model/account-type';
import {Role} from '../domain/model/role.entity';
import {RoleAssignment} from '../domain/model/role-assignment.entity';
import {RoleAssignmentStatus} from '../domain/model/role-assignment-status';
import {RoleAssignmentsApiEndpoint, RolesApiEndpoint, UsersApiEndpoint} from './iam-api-endpoints';
import {UserAccountAssembler} from './user-account-assembler';
import {RoleAssignmentAssembler} from './role-assignment-assembler';
import {SignUpResource, UserAccountResource} from './user-account-resource';
import {RoleAssignmentResource} from './role-resource';

/**
 * Facade of the IAM bounded context towards the REST API.
 */
@Injectable({providedIn: 'root'})
export class IamApi extends BaseApi {
  private readonly http = inject(HttpClient);
  private readonly usersUrl = `${environment.apiBaseUrl}/users`;
  private readonly assignmentsUrl = `${environment.apiBaseUrl}/roleAssignments`;
  private readonly userAssembler = new UserAccountAssembler();
  private readonly assignmentAssembler = new RoleAssignmentAssembler();

  private readonly usersEndpoint = new UsersApiEndpoint(this.http);
  private readonly rolesEndpoint = new RolesApiEndpoint(this.http);
  private readonly assignmentsEndpoint = new RoleAssignmentsApiEndpoint(this.http);

  /**
   * Exchanges the credentials for a JSON Web Token (POST /tokens) and loads the account with it.
   * Errors carry an i18n key as message.
   */
  signIn(email: string, password: string, accountType: AccountType): Observable<{user: UserAccount; token: string}> {
    return this.http.post<{id: number; token: string}>(`${environment.apiBaseUrl}/tokens`,
      {username: email, password}).pipe(
      catchError((e: HttpErrorResponse) => throwError(() => new Error(e.status === 422
        ? 'iam.errors.account-disabled' : 'iam.errors.invalid-credentials'))),
      switchMap(({id, token}) => this.http.get<UserAccountResource>(`${this.usersUrl}/${id}`,
        {headers: {Authorization: `Bearer ${token}`}}).pipe(
        map(resource => {
          const user = this.userAssembler.toEntityFromResource(resource);
          if (user.accountType !== accountType) throw new Error('iam.errors.wrong-account-type');
          return {user, token};
        })))
    );
  }

  /**
   * Registers a new account (POST /users, public). The backend gives it the default role.
   */
  signUp(resource: SignUpResource): Observable<UserAccount> {
    const {email, ...rest} = resource;
    return this.http.post<UserAccountResource>(this.usersUrl, {...rest, username: email}).pipe(
      catchError((e: HttpErrorResponse) => throwError(() => new Error(e.status === 409
        ? 'iam.errors.email-taken' : 'iam.errors.invalid'))),
      map(created => this.userAssembler.toEntityFromResource(created))
    );
  }

  /**
   * Changes the password of the signed-in user; the backend checks the current one.
   */
  changePassword(userId: number, currentPassword: string, newPassword: string): Observable<void> {
    return this.http.patch<void>(`${this.usersUrl}/${userId}/password`, {currentPassword, newPassword}).pipe(
      // The backend answers 400 with the i18n reason (current-password-wrong, same-password) as detail.
      catchError((e: HttpErrorResponse) => throwError(() => new Error(
        e.status === 400 && e.error?.detail ? `iam.errors.${e.error.detail}` : 'iam.errors.invalid')))
    );
  }

  getUsers(): Observable<UserAccount[]> {
    return this.usersEndpoint.getAll();
  }

  getUserById(id: number): Observable<UserAccount> {
    return this.usersEndpoint.getById(id);
  }

  /**
   * Updates the data and status of a user (ADMIN only; the password is never sent).
   */
  updateUser(id: number, changes: {firstName: string; lastName: string; email: string; status: UserStatus}):
    Observable<UserAccount> {
    const {email, ...rest} = changes;
    return this.http.patch<UserAccountResource>(`${this.usersUrl}/${id}`, {...rest, username: email}).pipe(
      catchError((e: HttpErrorResponse) => throwError(() => new Error(e.status === 409
        ? 'iam.errors.email-taken' : 'iam.errors.invalid'))),
      map(updated => this.userAssembler.toEntityFromResource(updated))
    );
  }

  deleteUser(id: number): Observable<void> {
    return this.usersEndpoint.delete(id);
  }

  getRoles(): Observable<Role[]> {
    return this.rolesEndpoint.getAll();
  }

  getRoleAssignments(): Observable<RoleAssignment[]> {
    return this.assignmentsEndpoint.getAll();
  }

  assignRole(userId: number, roleId: number): Observable<RoleAssignment> {
    const assignment = new RoleAssignment(0, userId, roleId, new Date().toISOString(), RoleAssignmentStatus.ASSIGNED);
    return this.assignmentsEndpoint.create(assignment);
  }

  revokeRole(assignmentId: number): Observable<RoleAssignment> {
    return this.http.patch<RoleAssignmentResource>(`${this.assignmentsUrl}/${assignmentId}`,
      {status: RoleAssignmentStatus.REVOKE}).pipe(
      map(updated => this.assignmentAssembler.toEntityFromResource(updated))
    );
  }
}
